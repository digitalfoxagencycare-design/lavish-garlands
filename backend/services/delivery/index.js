import { randomUUID, timingSafeEqual, createHash } from 'node:crypto';
import { check, text } from '../../security.js';
import { audit, settings, restoreStock, rider, settled } from '../../commerce.js';
import { shiprocketQuick } from './shiprocketQuick.js';
import { shadowfax } from './shadowfax.js';
import { borzo } from './borzo.js';

async function send(url, body, headers = {}, method = 'POST') {
  const response = await fetch(url, {
    method,
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', ...headers },
    redirect: 'error',
    signal: AbortSignal.timeout(5500),
  });
  if (!response.ok) throw Error('Provider unavailable');
  return response.json();
}
const names = {
  shiprocket_quick: 'Shiprocket Quick',
  shadowfax: 'Shadowfax',
  borzo: 'Borzo',
  self_delivery: 'Self delivery',
};
const fixture = { shiprocket_quick: [89, 10, 35], shadowfax: [99, 8, 28], borzo: [79, 15, 45] };
const sequence = ['booked', 'rider_assigned', 'picked_up', 'in_transit', 'delivered', 'cancelled'];
const digest = (s) => createHash('sha256').update(s).digest();
export function link(s) {
  if (typeof s !== 'string' || s.length > 500 || !/^https:\/\/[^\s"'<>\\]+$/i.test(s)) return;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && u.hostname && !u.username && !u.password ? s : undefined;
  } catch {
    return undefined;
  }
}
const eta = (n) => (Number.isFinite(+n) && +n > 0 ? Math.ceil(+n) : null);
export async function rank(providers, ctx, sort) {
  const quotes = await Promise.all(
    Object.entries(providers).map(async ([provider, p]) => {
      const base = { provider, name: names[provider], mode: p.mode };
      try {
        check(p.mode !== 'disabled');
        const [fee, pickupEta, deliveryEta] = fixture[provider] || [];
        const q = p.mode === 'sandbox' ? { fee, pickupEta, deliveryEta } : await p.quote(ctx);
        check(q.fee != null && q.fee !== '' && Number.isFinite(+q.fee) && +q.fee >= 0);
        return {
          ...base,
          available: true,
          fee: +q.fee,
          pickupEta: eta(q.pickupEta),
          deliveryEta: eta(q.deliveryEta),
        };
      } catch {
        return { ...base, available: false, fee: null, pickupEta: null, deliveryEta: null };
      }
    })
  );
  const byTime = (a, b) => (a.deliveryEta ?? Infinity) - (b.deliveryEta ?? Infinity);
  return quotes.sort(
    (a, b) =>
      Number(b.available) - Number(a.available) ||
      (sort === 'fastest' ? byTime(a, b) || a.fee - b.fee : a.fee - b.fee || byTime(a, b))
  );
}
function context(o, store, e) {
  const a = o.deliveryAddress;
  return {
    o,
    cod: o.paymentMode === 'COD' && o.paymentStatus === 'pending',
    pickup: {
      name: 'Lavish Garlands',
      phone: store.whatsapp.slice(-10),
      address: store.pickupAddress,
      city: 'Hyderabad',
      pincode: e.PICKUP_PINCODE || '501301',
      lat: e.PICKUP_LAT ? Number(e.PICKUP_LAT) : undefined,
      lng: e.PICKUP_LNG ? Number(e.PICKUP_LNG) : undefined,
    },
    drop: {
      ...a,
      phone: o.customerPhone,
      name: o.customerName,
      address: [a.line1, a.landmark, a.area, a.city, a.pincode].filter(Boolean).join(', '),
    },
  };
}
async function update(r, o, status, b, u) {
  check(sequence.includes(status), 'Invalid courier status');
  if (
    ['cancelled', 'delivered'].includes(o.courierStatus) ||
    sequence.indexOf(status) <= sequence.indexOf(o.courierStatus)
  )
    return o;
  check(o.orderStatus === 'out_for_delivery', 'Ride inactive', 409);
  o.courierStatus = status;
  o.courierHistory.push({ status, at: new Date() });
  if (b.riderName) o.riderName = text(b.riderName);
  if (b.riderPhone) o.riderPhone = text(b.riderPhone, 20);
  if (link(b.trackingUrl)) o.courierTrackingUrl = b.trackingUrl;
  if (status === 'delivered' || status === 'cancelled') {
    if (status === 'cancelled') await restoreStock(r, o);
    o.orderStatus = status;
    o.statusHistory.push({ status, at: new Date(), actor: u?._id || o.dispatchActor });
    if (status === 'delivered' && o.paymentMode === 'COD' && b.cashCollected === true)
      o.paymentStatus = 'paid';
  }
  await audit(r, u, 'courier.' + status, o.orderNumber, { provider: o.courierPartner });
  return r.save('Order', o);
}
export function delivery(api, { db, env: e, sandbox, order, post, guard }, mode) {
  const providers = {
    shiprocket_quick: shiprocketQuick(e, send),
    shadowfax: shadowfax(e, send),
    borzo: borzo(e, send),
  };
  for (const p of Object.values(providers))
    p.mode = p.configured
      ? p.ready && e.DELIVERY_WEBHOOK_SECRET
        ? 'live'
        : 'disabled'
      : sandbox
        ? 'sandbox'
        : 'disabled';
  api.get('/admin/integrations', guard('admin'), (req, res) =>
    res.json({
      razorpay: mode,
      ...Object.fromEntries(Object.entries(providers).map(([k, p]) => [k, p.mode])),
    })
  );
  api.get('/orders/:id/track', guard(), async (req, res) =>
    res.json(await db.run((r) => order(r, req.user, req.params.id)))
  );
  post('/delivery/quote', null, async ({ user, body }) => {
    const ctx = await db.run(async (r) =>
      context(await order(r, user, body.orderId), await settings(r), e)
    );
    return { quotes: await rank(providers, ctx, body.sort) };
  });
  post('/admin/orders/:id/dispatch', 'admin', async ({ user, params, body }) => {
    const k = body.provider;
    check(typeof k === 'string' && Object.hasOwn(names, k), 'Unknown courier');
    const self = k === 'self_delivery';
    const driver = self ? rider(body) : {};
    const p = self ? { mode: 'self' } : providers[k];
    check(
      p.mode !== 'disabled' && (body.testRide === true) === (p.mode === 'sandbox'),
      'Check dispatch mode',
      409
    );
    const validate = (o) => {
      check(
        self || o.paymentStatus !== 'advance_paid',
        'Collect the balance before courier dispatch, or use self delivery',
        409
      );
      check(
        o.orderStatus === 'crafting' &&
          !o.courierTrackingId &&
          !o.dispatchPending &&
          !o.refundState &&
          (o.paymentMode === 'COD' || settled(o)) &&
          (p.mode !== 'live' || o.paymentMode === 'COD' || o.gatewayMode === 'live'),
        'Order not dispatchable',
        409
      );
    };
    const ctx = await db.run(async (r) => {
      const o = await order(r, user, params.id);
      validate(o);
      return context(o, await settings(r), e);
    });
    if (!self) {
      const [quote] = await rank({ [k]: p }, ctx);
      check(quote.available, 'Courier unavailable', 409);
      check(p.mode !== 'live' || quote.fee === body.fee, 'Quote changed. Refresh quotes.', 409);
    }
    await db.run(async (r) => {
      const o = await order(r, user, params.id);
      validate(o);
      check(o.paymentStatus === ctx.o.paymentStatus, 'Payment changed. Refresh quotes.', 409);
      await r.save('Order', {
        ...o,
        dispatchPending: true,
        courierPartner: k,
        dispatchActor: user._id,
        courierMode: p.mode,
      });
      await audit(r, user, 'dispatch.requested', o.orderNumber, { provider: k, mode: p.mode });
    });
    const ride =
      p.mode === 'live'
        ? await p.book(ctx)
        : { id: (self ? 'SELF-' : 'TEST-') + randomUUID().slice(0, 12) };
    check(ride.id && String(ride.id).length <= 120, 'Missing tracking reference', 502);
    return db.run(async (r) => {
      const o = await order(r, user, params.id);
      check(o.dispatchPending && o.courierPartner === k, 'Check dispatch', 409);
      const at = new Date();
      o.statusHistory.push({ status: 'out_for_delivery', actor: user._id, at });
      await audit(r, user, 'dispatch.booked', o.orderNumber, { provider: k, id: ride.id });
      return r.save('Order', {
        ...o,
        ...driver,
        orderStatus: 'out_for_delivery',
        dispatchPending: false,
        courierTrackingId: String(ride.id),
        courierTrackingUrl: link(ride.url),
        courierStatus: 'booked',
        courierHistory: [{ status: 'booked', at }],
      });
    });
  });
  post('/admin/orders/:id/simulate', 'admin', ({ user, params }) =>
    db.run(async (r) => {
      const o = await order(r, user, params.id);
      check(
        sandbox && o.courierMode === 'sandbox' && o.orderStatus === 'out_for_delivery',
        'Test rides only',
        409
      );
      return update(
        r,
        o,
        sequence[sequence.indexOf(o.courierStatus) + 1],
        { riderName: 'Demo rider', cashCollected: true },
        user
      );
    })
  );
  post('/admin/orders/:id/collect', 'admin', ({ user, params }) =>
    db.run(async (r) => {
      const o = await order(r, user, params.id);
      check(
        o.orderStatus === 'delivered' && o.paymentMode === 'COD' && o.paymentStatus === 'pending',
        'Collection unavailable',
        409
      );
      await audit(r, user, 'cod.collected', o.orderNumber);
      return r.save('Order', { ...o, paymentStatus: 'paid' });
    })
  );
  api.post('/delivery/webhook/:provider', async (req, res) => {
    const k = req.params.provider;
    const token =
      req.get('X-Delivery-Token') ||
      req.get('X-Api-Key') ||
      req.get('authorization')?.replace(/^Bearer /, '');
    check(
      e.DELIVERY_WEBHOOK_SECRET &&
        token &&
        timingSafeEqual(digest(token), digest(e.DELIVERY_WEBHOOK_SECRET)),
      'Invalid webhook token',
      403
    );
    check(Object.hasOwn(providers, k));
    const b = req.body || {};
    const id =
      b.trackingId ??
      (k === 'borzo' ? b.order?.order_id : k === 'shadowfax' ? b.sfx_order_id : b.awb);
    check(['string', 'number'].includes(typeof id) && String(id).length > 0);
    const raw = String(b.status || b.order?.status || b.current_status || '')
      .toLowerCase()
      .replaceAll(' ', '_');
    const mapped = {
      allotted: 'rider_assigned',
      assigned: 'rider_assigned',
      courier_assigned: 'rider_assigned',
      dispatched: 'picked_up',
      out_for_delivery: 'in_transit',
      courier_departed: 'in_transit',
      completed: 'delivered',
      finished: 'delivered',
      canceled: 'cancelled',
      cancelled_by_customer: 'cancelled',
    };
    const status = Object.hasOwn(mapped, raw) ? mapped[raw] : raw;
    await db.run(async (r) => {
      const o = await r.one('Order', { courierTrackingId: String(id), courierPartner: k });
      check(o && o.courierMode, 'Unknown shipment', 404);
      await update(r, o, status, b);
    });
    res.json({ ok: true });
  });
}
