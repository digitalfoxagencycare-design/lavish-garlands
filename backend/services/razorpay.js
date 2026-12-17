import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
import { check } from '../security.js';
import { audit, restoreStock, settled } from '../commerce.js';

const mac = (key, data) => createHmac('sha256', key).update(data).digest();
function verify(key, data, sig) {
  check(
    typeof sig === 'string' &&
      /^[a-f0-9]{64}$/i.test(sig) &&
      timingSafeEqual(mac(key, data), Buffer.from(sig, 'hex')),
    'Invalid signature',
    403
  );
}
// Paise charged online: the advance for an advance order, otherwise the full total.
// Recomputed from stored server-side prices on every gateway call.
export const amount = (o) => {
  const n = o.items.reduce((sum, i) => sum + i.price * i.qty, 0);
  check(
    n === o.subtotal &&
      n + o.deliveryFee - o.discount === o.total &&
      Number.isSafeInteger(o.total * 100) &&
      o.total > 0,
    'Incorrect order total',
    409
  );
  if (o.paymentPlan !== 'advance') return o.total * 100;
  const adv = o.advanceAmount;
  check(
    Number.isSafeInteger(adv) &&
      adv >= 1 &&
      adv < o.total &&
      adv + (o.balanceDue ?? 0) + (o.balanceCollected ?? 0) === o.total,
    'Incorrect advance amount',
    409
  );
  return adv * 100;
};
const paid = (o) => settled(o) || o.paymentStatus === 'refunded';
function validatePayment(o, p) {
  check(
    p.order_id === o.razorpayOrderId &&
      p.currency === 'INR' &&
      p.amount === amount(o) &&
      /^pay_[a-zA-Z0-9]+$/.test(p.id),
    'Payment mismatch',
    409
  );
}
async function capture(r, o, p, u) {
  validatePayment(o, p);
  if (paid(o)) {
    check(o.razorpayPaymentId === p.id, 'Payment conflict', 409);
    return o;
  }
  o.razorpayPaymentId = p.id;
  o.paymentStatus = o.paymentPlan === 'advance' ? 'advance_paid' : 'paid';
  if (o.orderStatus === 'placed') {
    o.orderStatus = 'confirmed';
    o.statusHistory.push({ status: 'confirmed', at: new Date(), actor: o.customerId });
  }
  await audit(r, u, 'payment.captured', o.orderNumber, { paymentId: p.id });
  return r.save('Order', o);
}
async function refunded(r, o, p, u) {
  check(
    p.payment_id === o.razorpayPaymentId &&
      p.amount === amount(o) &&
      p.currency === 'INR' &&
      p.status === 'processed' &&
      typeof p.id === 'string',
    'Refund mismatch',
    409
  );
  if (o.paymentStatus === 'refunded') return o;
  check(settled(o), 'Capture missing', 409);
  o.paymentStatus = 'refunded';
  o.refundState = 'processed';
  o.refundId = p.id;
  if (['placed', 'confirmed', 'crafting'].includes(o.orderStatus) && !o.dispatchPending) {
    await restoreStock(r, o);
    o.orderStatus = 'cancelled';
    o.statusHistory.push({ status: 'cancelled', actor: u?._id || o.customerId, at: new Date() });
  }
  // Only the online amount goes back through the gateway. A balance collected offline
  // for an advance order is recorded here so the florist returns it by hand.
  await audit(r, u, 'refund.processed', o.orderNumber, {
    id: p.id,
    ...(o.balanceCollected ? { offlineBalanceToReturn: o.balanceCollected } : {}),
  });
  return r.save('Order', o);
}

export function payments(api, { db, order, env, sandbox, post }) {
  const { RAZORPAY_KEY_ID: key, RAZORPAY_KEY_SECRET: secret, RAZORPAY_WEBHOOK_SECRET: hook } = env;
  const mock = sandbox && !key && !secret;
  const mode = mock
    ? 'mock'
    : key && secret && hook && /^rzp_(live|test)_/.test(key)
      ? key.startsWith('rzp_test_')
        ? 'test'
        : 'live'
      : 'disabled';
  const signing = mock ? randomBytes(32) : secret;
  async function request(path, body, headers = {}) {
    const result = await fetch('https://api.razorpay.com/v1/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: 'Basic ' + Buffer.from(key + ':' + secret).toString('base64'),
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    check(result.ok, 'Gateway unavailable', 502);
    return result.json();
  }
  const start = '/payments/razorpay/';
  post(start + 'create-order', 'customer', async ({ user, body }) => {
    check(mode !== 'disabled', 'Online payment unavailable', 409);
    const o = await db.run(async (r) => {
      const row = await order(r, user, body.orderId);
      check(
        row.paymentMode === 'RAZORPAY' &&
          row.orderStatus === 'placed' &&
          !paid(row) &&
          (!row.gatewayMode || row.gatewayMode === mode),
        'Not payable',
        409
      );
      amount(row);
      if (row.razorpayOrderId) return row;
      check(!row.paymentPending, 'Payment setup pending reconciliation', 409);
      return r.save('Order', { ...row, paymentPending: true, gatewayMode: mode });
    });
    let id = o.razorpayOrderId;
    if (!id) {
      const data = { amount: amount(o), currency: 'INR', receipt: o.orderNumber };
      const result = mock ? { ...data, id: 'order_' + o._id } : await request('orders', data);
      check(
        /^order_[a-zA-Z0-9]+$/.test(result.id) &&
          result.amount === data.amount &&
          result.currency === 'INR',
        'Invalid gateway order',
        502
      );
      id = result.id;
      await db.run(async (r) => {
        const row = await order(r, user, o._id);
        await r.save('Order', { ...row, razorpayOrderId: id, paymentPending: false });
        await audit(r, user, 'payment.created', o.orderNumber, { id, mode });
      });
    }
    const response = {
      mode,
      key: mock ? undefined : key,
      amount: amount(o),
      currency: 'INR',
      razorpay_order_id: id,
    };
    if (mock) {
      response.razorpay_payment_id = 'pay_' + o._id;
      response.razorpay_signature = mac(signing, id + '|' + response.razorpay_payment_id).toString(
        'hex'
      );
    }
    return response;
  });
  post(start + 'verify', 'customer', async ({ user, body: b }) => {
    const o = await db.run((r) => order(r, user, b.orderId));
    const id = b.razorpay_payment_id;
    check(
      mode !== 'disabled' &&
        o.gatewayMode === mode &&
        o.razorpayOrderId &&
        o.razorpayOrderId === b.razorpay_order_id &&
        typeof id === 'string' &&
        /^pay_[A-Za-z0-9]+$/.test(id),
      'Invalid payment reference',
      400
    );
    verify(signing, o.razorpayOrderId + '|' + id, b.razorpay_signature);
    if (paid(o) && o.razorpayPaymentId === id) return o;
    const p = mock
      ? { id, order_id: o.razorpayOrderId, currency: 'INR', amount: amount(o), status: 'captured' }
      : await request('payments/' + id);
    check(
      p.id === id && p.status === 'captured',
      'Awaiting payment capture. Check My orders.',
      409
    );
    return db.run(async (r) => capture(r, await order(r, user, o._id), p, user));
  });
  api.post(start + 'webhook', async (req, res) => {
    check(hook && mode !== 'disabled' && req.rawBody, 'Webhook unavailable', 403);
    verify(hook, req.rawBody, req.get('X-Razorpay-Signature'));
    const { event, payload } = req.body;
    if (['payment.captured', 'payment.failed', 'refund.processed'].includes(event)) {
      const refund = event === 'refund.processed';
      const p = payload?.[refund ? 'refund' : 'payment']?.entity;
      const id = refund ? p?.payment_id : p?.order_id;
      check(typeof id === 'string' && id.length > 0);
      await db.run(async (r) => {
        const o = await r.one(
          'Order',
          refund ? { razorpayPaymentId: id } : { razorpayOrderId: id }
        );
        check(o && o.gatewayMode === mode, 'Order not available yet', 409);
        if (refund) return refunded(r, o, p);
        validatePayment(o, p);
        if (event === 'payment.captured') {
          check(p.status === 'captured');
          return capture(r, o, p);
        }
        check(p.status === 'failed');
        if (o.paymentStatus === 'pending' && o.failedPaymentId !== p.id) {
          await r.save('Order', { ...o, failedPaymentId: p.id });
          await audit(r, null, event, o.orderNumber, { id: p.id });
        }
      });
    }
    res.json({ ok: true });
  });
  post('/admin/orders/:id/refund', 'admin', async ({ user, params }) => {
    const o = await db.run(async (r) => {
      const row = await order(r, user, params.id);
      check(
        settled(row) &&
          !row.refundState &&
          !row.dispatchPending &&
          row.orderStatus !== 'out_for_delivery',
        'Refund unavailable or already requested',
        409
      );
      check(
        row.paymentMode === 'COD' ||
          (mode !== 'disabled' && row.gatewayMode === mode && row.razorpayPaymentId),
        'Check gateway configuration',
        409
      );
      amount(row);
      await audit(r, user, 'refund.requested', row.orderNumber);
      return r.save('Order', { ...row, refundState: 'pending' });
    });
    let result;
    try {
      result =
        mock || o.paymentMode === 'COD'
          ? {
              id: 'local_' + o._id,
              status: 'processed',
              payment_id: o.razorpayPaymentId,
              currency: 'INR',
              amount: amount(o),
            }
          : await request(
              'payments/' + o.razorpayPaymentId + '/refund',
              { amount: amount(o), receipt: o.orderNumber },
              { 'X-Refund-Idempotency': 'refund-' + o._id }
            );
    } catch (error) {
      // The gateway call uses a stable idempotency key, so releasing the lock allows a safe retry.
      await db.run(async (r) => {
        const row = await order(r, user, o._id);
        if (row.refundState === 'pending' && !row.refundId && row.paymentStatus === 'paid') {
          const rest = { ...row };
          delete rest.refundState;
          await audit(r, user, 'refund.failed', row.orderNumber);
          await r.save('Order', rest);
        }
      });
      throw error;
    }
    return db.run(async (r) => {
      const row = await order(r, user, o._id);
      if (row.paymentStatus === 'refunded') return row;
      if (result.status === 'processed') return refunded(r, row, result, user);
      check(result.id && result.status === 'pending', 'Refund requires review', 502);
      return r.save('Order', { ...row, refundId: result.id });
    });
  });
  return mode;
}
