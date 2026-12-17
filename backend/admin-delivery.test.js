import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { database } from './db.js';
import { seed } from './seed.js';
import { appFor } from './server.js';
import { metrics, zoneFor, deliveryFee, bookable, publicOrder } from './commerce.js';

// 10:00 IST on 2026-12-17.
let now = new Date('2026-12-17T04:30:00Z');
const TODAY = '2026-12-17';
const TOMORROW = '2026-12-18';

async function boot(t, options = {}) {
  const db = await database('memory');
  const admin = await seed(db, true);
  const secret = randomBytes(40).toString('hex');
  const server = appFor(db, { secret, env: {}, clock: () => now, ...options }).listen(
    0,
    '127.0.0.1'
  );
  await once(server, 'listening');
  t.after(async () => {
    server.close();
    await db.close();
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1/';
  async function req(path, token, body, status = 200, method = body ? 'POST' : 'GET', extra = {}) {
    const res = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...extra,
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    const json = await res.json();
    assert.equal(res.status, status, method + ' ' + path + ' ' + (json.error || ''));
    return json;
  }
  const a = (await req('auth/login', null, admin)).token;
  const c = (
    await req('auth/signup', null, {
      name: 'Test customer',
      phone: '9000000021',
      password: randomBytes(12).toString('hex'),
    })
  ).token;
  const { settings } = await req('catalog.json');
  const photo = '/images/' + 'ab'.repeat(7) + '.webp';
  const item = await req('admin/products', a, {
    name: 'Quick Marigold Mala',
    category: settings.categories[0],
    description: 'Ready same day',
    price: 500,
    images: [photo],
    leadTimeHours: 0,
    stockQty: 4,
    lowStockThreshold: 2,
  });
  const order = (extra = {}) => ({
    deliveryDate: TOMORROW,
    deliverySlot: 'Evening 5-9 PM',
    deliveryAddress: { line1: 'Temple Road', area: 'Uppal', city: 'Hyderabad', pincode: '500039' },
    items: [{ productId: item._id, price: 500, qty: 1 }],
    paymentMode: 'COD',
    requestKey: randomUUID(),
    ...extra,
  });
  return { req, a, c, settings, item, order, base };
}

test('Admin routes reject anonymous and customer tokens', async (t) => {
  const { req, c, order, a } = await boot(t);
  const placed = await req('orders', c, order());
  const routes = [
    ['admin/dashboard', 'GET'],
    ['admin/orders', 'GET'],
    ['admin/customers', 'GET'],
    ['admin/settings', 'GET'],
    ['admin/settings', 'PATCH', { deliveryFee: 1 }],
    ['admin/products', 'POST', { name: 'x' }],
    ['admin/orders/' + placed._id, 'PATCH', { orderStatus: 'confirmed' }],
    ['admin/orders/' + placed._id + '/rider', 'PATCH', { riderName: 'Ravi' }],
    ['admin/orders/' + placed._id + '/payment', 'PATCH', { paymentStatus: 'paid' }],
  ];
  for (const [path, method, body] of routes) {
    await req(path, null, body, 401, method);
    await req(path, c, body, 403, method);
    await req(path, 'not-a-jwt', body, 401, method);
  }
  // A forged token signed with another secret is refused.
  const forged =
    Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url') +
    '.' +
    Buffer.from(JSON.stringify({ sub: 'x', role: 'admin' })).toString('base64url') +
    '.' +
    'a'.repeat(43);
  await req('admin/dashboard', forged, undefined, 401);
  assert.ok((await req('admin/dashboard', a)).todayOrders >= 1);
});

test('Order status lifecycle allows only forward steps and audited cancellation', async (t) => {
  const { req, a, c, order, item } = await boot(t);
  const o = await req('orders', c, order({ items: [{ productId: item._id, price: 500, qty: 2 }] }));
  const path = 'admin/orders/' + o._id;
  const move = (orderStatus, status = 200) => req(path, a, { orderStatus }, status, 'PATCH');
  await move('crafting', 409);
  await move('out_for_delivery', 409);
  await move('bogus', 409);
  await move('confirmed');
  await move('placed', 409);
  await move('crafting');
  assert.equal((await req('admin/products', a)).find((p) => p._id === item._id).stockQty, 2);
  const cancelled = await move('cancelled');
  assert.deepEqual(
    cancelled.statusHistory.map((h) => h.status),
    ['placed', 'confirmed', 'crafting', 'cancelled']
  );
  assert.ok(cancelled.statusHistory.every((h) => h.at && h.actor));
  assert.equal((await req('admin/products', a)).find((p) => p._id === item._id).stockQty, 4);
  await move('confirmed', 409);
  const audit = await req('admin/audit', a);
  assert.ok(audit.some((x) => x.action === 'order.status' && x.detail.status === 'cancelled'));
});

test('Zones, cutoff and blocked dates drive serviceability and pricing', async (t) => {
  const { req, a, c, settings, order } = await boot(t);
  await req(
    'admin/settings',
    a,
    { zones: [{ name: 'X', fee: 1, pincodes: ['110001'] }] },
    400,
    'PATCH'
  );
  await req(
    'admin/settings',
    a,
    {
      zones: [
        { name: 'East', fee: 99, pincodes: ['500039'] },
        { name: 'Dup', fee: 50, pincodes: ['500039'] },
      ],
    },
    400,
    'PATCH'
  );
  await req('admin/settings', a, { sameDayCutoff: '25:00' }, 400, 'PATCH');
  await req('admin/settings', a, { blockedDates: ['2026-02-30'] }, 400, 'PATCH');
  const saved = await req(
    'admin/settings',
    a,
    {
      zones: [{ name: 'East', fee: 99, pincodes: ['500039', '501301'] }],
      sameDayCutoff: '09:00',
      blockedDates: ['2026-12-25'],
    },
    200,
    'PATCH'
  );
  assert.equal(saved.zones[0].fee, 99);
  const east = await req('serviceability?pincode=500039');
  assert.deepEqual(
    { zone: east.zone, fee: east.deliveryFee, cutoff: east.sameDayCutoff },
    { zone: 'East', fee: 99, cutoff: '09:00' }
  );
  const flat = await req('serviceability?pincode=500088');
  assert.equal(flat.zone, null);
  assert.equal(flat.deliveryFee, settings.deliveryFee);
  assert.equal((await req('serviceability?pincode=110001')).serviceable, false);

  const zoned = await req('orders', c, order());
  assert.equal(zoned.deliveryFee, 99);
  assert.equal(zoned.total, 599);
  const other = await req(
    'orders',
    c,
    order({ deliveryAddress: { ...order().deliveryAddress, pincode: '500088' } })
  );
  assert.equal(other.deliveryFee, settings.deliveryFee);

  // 10:00 IST is past the 09:00 cutoff for a same-day evening slot.
  const late = await req('orders', c, order({ deliveryDate: TODAY }), 400);
  assert.match(late.error, /Same-day orders close at 09:00/);
  await req('admin/settings', a, { sameDayCutoff: '12:00' }, 200, 'PATCH');
  assert.equal((await req('orders', c, order({ deliveryDate: TODAY }))).deliveryDate, TODAY);
  await req('admin/settings', a, { sameDayCutoff: '' }, 200, 'PATCH');
  assert.match(
    (await req('orders', c, order({ deliveryDate: '2026-12-25' }), 400)).error,
    /not delivering/
  );
});

test('Admin filters, rider assignment and public tracking', async (t) => {
  const { req, a, c, order } = await boot(t);
  const first = await req('orders', c, order());
  await req('orders', c, order({ deliverySlot: 'Morning 6-9 AM' }));
  assert.equal((await req('admin/orders?slot=Morning%206-9%20AM', a)).length, 1);
  assert.equal((await req('admin/orders?payment=pending&mode=COD', a)).length, 2);
  assert.equal((await req('admin/orders?payment=paid', a)).length, 0);
  await req('admin/orders?payment=maybe', a, undefined, 400);
  await req('admin/orders?status=shipped', a, undefined, 400);

  const path = 'admin/orders/' + first._id;
  await req(path + '/rider', a, { riderName: 'Ravi' }, 409, 'PATCH');
  await req(path, a, { orderStatus: 'confirmed' }, 200, 'PATCH');
  await req(path + '/rider', a, { riderPhone: '12345' }, 400, 'PATCH');
  const assigned = await req(
    path + '/rider',
    a,
    { riderName: 'Ravi', riderPhone: '+91 98765 43210', deliveryNotes: 'Call at gate' },
    200,
    'PATCH'
  );
  assert.equal(assigned.riderPhone, '9876543210');
  await req(path, a, { orderStatus: 'crafting' }, 200, 'PATCH');

  const query = (n, p) => 'track?order=' + encodeURIComponent(n) + '&phone=' + p;
  await req(query(first.orderNumber, '9000000099'), null, undefined, 404);
  await req(query('LG-NOTANORDER', '9000000021'), null, undefined, 400);
  let view = await req(query(first.orderNumber.toLowerCase(), '+919000000021'));
  assert.equal(view.orderStatus, 'crafting');
  assert.equal(view.riderName, undefined);
  for (const hidden of ['_id', 'customerId', 'customerPhone', 'deliveryAddress', 'requestKey'])
    assert.ok(!(hidden in view), hidden + ' must stay private');

  const out = await req(
    'admin/orders/' + first._id + '/dispatch',
    a,
    { provider: 'self_delivery', riderName: 'Suresh', riderPhone: '9876500000' },
    200
  );
  assert.equal(out.orderStatus, 'out_for_delivery');
  assert.equal(out.riderName, 'Suresh');
  assert.equal(out.deliveryNotes, 'Call at gate');
  view = await req(query(first.orderNumber, '9000000021'));
  assert.equal(view.riderPhone, '9876500000');
  assert.deepEqual(
    view.statusHistory.map((h) => h.status),
    ['placed', 'confirmed', 'crafting', 'out_for_delivery']
  );
  assert.ok(view.statusHistory.every((h) => !('actor' in h)));
});

test('Razorpay webhook verifies the raw-body HMAC and is idempotent', async (t) => {
  const hook = randomBytes(32).toString('hex');
  const { req, c, order, base } = await boot(t, {
    sandbox: true,
    env: { RAZORPAY_WEBHOOK_SECRET: hook },
  });
  const o = await req('orders', c, order({ paymentMode: 'RAZORPAY' }));
  const gateway = await req('payments/razorpay/create-order', c, { orderId: o._id });
  const body = (event, status, id = 'pay_hook1') =>
    JSON.stringify({
      event,
      payload: {
        payment: {
          entity: {
            id,
            order_id: gateway.razorpay_order_id,
            amount: gateway.amount,
            currency: 'INR',
            status,
          },
        },
      },
    });
  const send = (raw, signature, status = 200) =>
    fetch(base + 'payments/razorpay/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': signature },
      body: raw,
    }).then((r) => assert.equal(r.status, status));
  const sign = (raw) => createHmac('sha256', hook).update(raw).digest('hex');

  const failed = body('payment.failed', 'failed', 'pay_fail1');
  await send(failed, sign(failed));
  assert.equal(
    (await req('track?order=' + o.orderNumber + '&phone=9000000021')).paymentRetry,
    true
  );

  const captured = body('payment.captured', 'captured');
  await send(captured, 'b'.repeat(64), 403);
  await send(captured, sign(captured).slice(0, 40), 403);
  // Re-serialised JSON with the same meaning must fail: the HMAC is over raw bytes.
  await send(JSON.stringify(JSON.parse(captured), null, 1), sign(captured), 403);
  await send(captured, sign(captured));
  await send(captured, sign(captured));
  const paid = await req('orders/' + o._id, c);
  assert.equal(paid.paymentStatus, 'paid');
  assert.equal(paid.orderStatus, 'confirmed');
  assert.equal(paid.statusHistory.length, 2);
  // A different payment for an already-paid order is a conflict, not a second capture.
  const other = body('payment.captured', 'captured', 'pay_other');
  await send(other, sign(other), 409);
});

test('Pure helpers: zones, fees, cutoff, metrics and redaction', () => {
  const store = {
    deliveryFee: 149,
    freeDeliveryThreshold: 3000,
    zones: [{ name: 'Near', fee: 49, pincodes: ['501301'] }],
    sameDayCutoff: '14:00',
    blockedDates: ['2026-12-25'],
  };
  assert.deepEqual(zoneFor(store, '501301'), { zone: 'Near', fee: 49 });
  assert.deepEqual(zoneFor(store, '500001'), { zone: null, fee: 149 });
  assert.equal(deliveryFee(store, '501301', 100), 49);
  assert.equal(deliveryFee(store, '501301', 3000), 0);
  assert.doesNotThrow(() => bookable(store, TODAY, new Date('2026-12-17T08:29:00Z')));
  assert.throws(() => bookable(store, TODAY, new Date('2026-12-17T08:30:00Z')));
  assert.doesNotThrow(() => bookable(store, TOMORROW, new Date('2026-12-17T12:00:00Z')));
  assert.throws(() => bookable(store, '2026-12-25', now));
  assert.doesNotThrow(() => bookable({ deliveryFee: 0 }, TODAY, now));

  const order = (o) => ({
    createdAt: now,
    paymentStatus: 'paid',
    orderStatus: 'confirmed',
    total: 100,
    deliveryDate: TODAY,
    ...o,
  });
  const m = metrics(
    [
      order(),
      order({ deliveryDate: TOMORROW, paymentStatus: 'pending' }),
      order({ orderStatus: 'cancelled' }),
      order({ createdAt: new Date('2026-12-01'), orderStatus: 'delivered' }),
    ],
    now,
    [
      { isActive: true, trackStock: true, stockQty: 1, lowStockThreshold: 2 },
      { isActive: false, trackStock: true, stockQty: 9, lowStockThreshold: 2 },
    ]
  );
  assert.equal(m.todayRevenue, 100);
  assert.equal(m.totalRevenue, 200);
  assert.equal(m.todayDeliveries, 1);
  assert.equal(m.upcomingDeliveries, 1);
  assert.equal(m.lowStockProducts, 1);
  assert.equal(m.disabledProducts, 1);

  const view = publicOrder({
    orderNumber: 'LG-1',
    orderStatus: 'crafting',
    statusHistory: [{ status: 'placed', at: now, actor: 'x' }],
    deliveryAddress: { line1: 'Private', area: 'Uppal', pincode: '500039' },
    items: [{ name: 'Mala', qty: 1, price: 1, productId: 'p' }],
    riderPhone: '9999999999',
    razorpayPaymentId: 'pay_secret',
  });
  assert.equal(view.riderPhone, undefined);
  assert.ok(!JSON.stringify(view).includes('Private'));
  assert.ok(!JSON.stringify(view).includes('pay_secret'));
});
