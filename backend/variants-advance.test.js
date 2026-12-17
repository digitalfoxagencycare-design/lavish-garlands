import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { database } from './db.js';
import { seed } from './seed.js';
import { appFor } from './server.js';
import { advanceTerms, collected, linePrice, productVariants } from './commerce.js';
import { amount } from './services/razorpay.js';

const DAY = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);

async function boot(t) {
  const hook = randomBytes(32).toString('hex');
  const db = await database('memory');
  const admin = await seed(db, true);
  const server = appFor(db, {
    secret: randomBytes(40).toString('hex'),
    sandbox: true,
    env: { RAZORPAY_WEBHOOK_SECRET: hook },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.close();
    await db.close();
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1/';
  async function req(path, token, body, status = 200, method = body ? 'POST' : 'GET') {
    const res = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    assert.equal(res.status, status, method + ' ' + path + ' ' + (json.error || ''));
    return json;
  }
  async function hookCall(event, entity, status = 200) {
    const raw = JSON.stringify({ event, payload: { payment: { entity } } });
    const res = await fetch(base + 'payments/razorpay/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Razorpay-Signature': createHmac('sha256', hook).update(raw).digest('hex'),
      },
      body: raw,
    });
    assert.equal(res.status, status, event);
  }
  const a = (await req('auth/login', null, admin)).token;
  const c = (
    await req('auth/signup', null, {
      name: 'Variant buyer',
      phone: '9000000041',
      password: randomBytes(12).toString('hex'),
    })
  ).token;
  const { settings, products } = await req('catalog.json');
  const plain = products.find((p) => p.leadTimeHours <= 48);
  const mala = await req('admin/products', a, {
    name: 'Rose Varmala',
    category: settings.categories[0],
    description: 'Pair of rose garlands',
    price: 1500,
    images: ['/images/' + 'cd'.repeat(7) + '.webp'],
    leadTimeHours: 12,
    stockQty: 10,
    variants: [
      { sku: 'rv-3ft', label: '3 ft', price: 1500 },
      { sku: 'RV-4FT', label: '4 ft', price: 1900 },
      { sku: 'RV-PAIR', label: 'Pair', price: 3200, isActive: false },
    ],
  });
  const order = (items, extra = {}) => ({
    deliveryDate: DAY,
    deliverySlot: 'Evening 5-9 PM',
    deliveryAddress: { line1: 'Lake View', area: 'Uppal', city: 'Hyderabad', pincode: '500039' },
    items,
    paymentMode: 'COD',
    requestKey: randomUUID(),
    ...extra,
  });
  return { req, hookCall, a, c, settings, plain, mala, order };
}

test('Variant pricing is server-side and products without variants are unchanged', async (t) => {
  const { req, a, c, settings, plain, mala, order } = await boot(t);
  assert.deepEqual(
    mala.variants.map((v) => [v.sku, v.price, v.isActive]),
    [
      ['RV-3FT', 1500, true],
      ['RV-4FT', 1900, true],
      ['RV-PAIR', 3200, false],
    ]
  );
  const base = {
    name: 'Bad',
    category: settings.categories[0],
    description: 'x',
    price: 10,
    images: mala.images,
  };
  for (const variants of [
    [
      { sku: 'A', label: 'x', price: 1 },
      { sku: 'a', label: 'y', price: 2 },
    ],
    [{ sku: 'A', label: 'x', price: 0 }],
    [{ sku: 'A B', label: 'x', price: 5 }],
    [{ sku: 'A', label: '', price: 5 }],
    'nope',
  ])
    await req('admin/products', a, { ...base, variants }, 400);

  const line = (sku, price, qty = 1) => ({ productId: mala._id, variantSku: sku, price, qty });
  await req('orders', c, order([{ productId: mala._id, price: 1500, qty: 1 }]), 409);
  await req('orders', c, order([line('RV-4FT', 1500)]), 409);
  await req('orders', c, order([line('RV-PAIR', 3200)]), 409);
  await req('orders', c, order([line('RV-NOPE', 1500)]), 409);
  await req(
    'orders',
    c,
    order([{ productId: plain._id, price: plain.price, qty: 1, variantSku: 'RV-3FT' }]),
    409
  );
  const o = await req('orders', c, order([line('RV-4FT', 1900, 2), line('RV-3FT', 1500)]));
  assert.equal(o.subtotal, 5300);
  assert.deepEqual(
    o.items.map((i) => [i.variantSku, i.variantLabel, i.price, i.qty]),
    [
      ['RV-4FT', '4 ft', 1900, 2],
      ['RV-3FT', '3 ft', 1500, 1],
    ]
  );
  // Stock is shared across a product's variants.
  assert.equal((await req('admin/products', a)).find((p) => p._id === mala._id).stockQty, 7);

  const legacy = await req(
    'orders',
    c,
    order([{ productId: plain._id, price: plain.price, qty: 1 }])
  );
  assert.equal(legacy.items[0].variantSku, undefined);
  assert.equal(legacy.paymentPlan, undefined);

  // Removing all variants returns the product to single-price ordering.
  await req('admin/products/' + mala._id, a, { variants: [] }, 200, 'PATCH');
  await req('orders', c, order([{ productId: mala._id, price: 1500, qty: 1 }]));
});

test('Advance payment amounts are computed and enforced by the server', async (t) => {
  const { req, hookCall, a, c, mala, order } = await boot(t);
  const line = [{ productId: mala._id, variantSku: 'RV-4FT', price: 1900, qty: 1 }];
  const advance = (extra = {}) =>
    order(line, { paymentMode: 'RAZORPAY', paymentPlan: 'advance', ...extra });
  await req('orders', c, advance(), 409);
  await req('admin/settings', a, { advancePercent: 95 }, 400, 'PATCH');
  await req('admin/settings', a, { advancePaymentEnabled: 'yes' }, 400, 'PATCH');
  await req(
    'admin/settings',
    a,
    { advancePaymentEnabled: true, advancePercent: 30, advanceMinOrder: 2000 },
    200,
    'PATCH'
  );
  // 1900 + 149 delivery = 2049, above the 2000 minimum.
  await req('orders', c, advance({ paymentMode: 'COD' }), 400);
  await req('orders', c, advance({ paymentPlan: 'half' }), 400);
  await req(
    'orders',
    c,
    advance({ items: [{ productId: mala._id, variantSku: 'RV-3FT', price: 1500, qty: 1 }] }),
    409
  );
  const o = await req(
    'orders',
    c,
    advance({ advanceAmount: 1, balanceDue: 0, total: 1, amount: 100 })
  );
  assert.equal(o.total, 2049);
  assert.equal(o.advanceAmount, Math.ceil(2049 * 0.3));
  assert.equal(o.balanceDue, 2049 - o.advanceAmount);
  assert.equal(o.paymentStatus, 'pending');

  const pay = 'payments/razorpay/';
  const g = await req(pay + 'create-order', c, { orderId: o._id, amount: 1 });
  assert.equal(g.amount, o.advanceAmount * 100);

  // Tampered signature and a payment for the full total are both refused.
  await req(pay + 'verify', c, { orderId: o._id, ...g, razorpay_signature: 'f'.repeat(64) }, 403);
  const entity = (amountPaise, id = 'pay_adv1') => ({
    id,
    order_id: g.razorpay_order_id,
    amount: amountPaise,
    currency: 'INR',
    status: 'captured',
  });
  await hookCall('payment.captured', entity(o.total * 100), 409);
  await hookCall('payment.captured', entity(g.amount));
  let row = await req('orders/' + o._id, c);
  assert.equal(row.paymentStatus, 'advance_paid');
  assert.equal(row.orderStatus, 'confirmed');
  assert.equal((await req('admin/dashboard', a)).totalRevenue, o.advanceAmount);
  assert.equal((await req('admin/dashboard', a)).balanceOutstanding, o.balanceDue);
  assert.equal((await req('admin/orders?payment=advance_paid', a)).length, 1);

  const view = await req('track?order=' + o.orderNumber + '&phone=9000000041');
  assert.deepEqual([view.advanceAmount, view.balanceDue], [o.advanceAmount, o.balanceDue]);
  assert.equal(view.items[0].variantLabel, '4 ft');

  // Courier rides cannot collect the balance; self delivery can.
  const path = 'admin/orders/' + o._id;
  await req(path, a, { orderStatus: 'crafting' }, 200, 'PATCH');
  await req(path + '/dispatch', a, { provider: 'borzo', testRide: true, fee: 79 }, 409);
  await req(path + '/dispatch', a, { provider: 'self_delivery' });
  await req(path, a, { orderStatus: 'delivered' }, 400, 'PATCH');

  await req(path + '/balance', c, { method: 'cash' }, 403);
  await req(path + '/balance', a, { method: 'cheque' }, 400);
  row = await req(path + '/balance', a, { method: 'upi' });
  assert.equal(row.paymentStatus, 'paid');
  assert.equal(row.balanceDue, 0);
  assert.equal(row.balanceCollected, o.balanceDue);
  assert.equal(row.balanceMethod, 'upi');
  await req(path + '/balance', a, { method: 'upi' }, 409);
  assert.equal((await req('admin/dashboard', a)).totalRevenue, o.total);
  assert.equal(
    (await req(path, a, { orderStatus: 'delivered' }, 200, 'PATCH')).orderStatus,
    'delivered'
  );
  assert.ok((await req('admin/audit', a)).some((x) => x.action === 'order.balance'));
});

test('Balance can be confirmed at delivery and the online advance is refunded', async (t) => {
  const { req, a, c, mala, order } = await boot(t);
  await req('admin/settings', a, { advancePaymentEnabled: true, advancePercent: 50 }, 200, 'PATCH');
  const line = [{ productId: mala._id, variantSku: 'RV-3FT', price: 1500, qty: 2 }];
  const pay = 'payments/razorpay/';
  const place = async () => {
    const o = await req(
      'orders',
      c,
      order(line, { paymentMode: 'RAZORPAY', paymentPlan: 'advance' })
    );
    const g = await req(pay + 'create-order', c, { orderId: o._id });
    await req(pay + 'verify', c, { orderId: o._id, ...g });
    return o;
  };
  // Full total 3000 (free delivery), advance 1500.
  const first = await place();
  assert.equal(first.advanceAmount, 1500);
  const path = 'admin/orders/' + first._id;
  await req(path, a, { orderStatus: 'cancelled' }, 409, 'PATCH');
  await req(path, a, { orderStatus: 'crafting' }, 200, 'PATCH');
  await req(path + '/dispatch', a, { provider: 'self_delivery' });
  const done = await req(
    path,
    a,
    { orderStatus: 'delivered', cashCollected: true, balanceMethod: 'cash' },
    200,
    'PATCH'
  );
  assert.equal(done.paymentStatus, 'paid');
  assert.equal(done.balanceCollected, 1500);

  const second = await place();
  const refunded = await req('admin/orders/' + second._id + '/refund', a, {});
  assert.equal(refunded.paymentStatus, 'refunded');
  assert.equal(refunded.orderStatus, 'cancelled');
});

test('Pure helpers: variants, advance terms, gateway amount and revenue', () => {
  assert.throws(() => productVariants(new Array(13).fill({ sku: 'A', label: 'a', price: 1 })));
  assert.deepEqual(linePrice({ price: 5, variants: [] }, undefined), { price: 5 });
  assert.throws(() => linePrice({ price: 5 }, 'X'));
  assert.deepEqual(
    linePrice(
      { name: 'M', price: 5, variants: [{ sku: 'X', label: 'x', price: 7, isActive: true }] },
      'X'
    ),
    { price: 7, variantSku: 'X', variantLabel: 'x' }
  );
  assert.equal(advanceTerms({ advancePaymentEnabled: false }, 1000), null);
  assert.equal(advanceTerms({ advancePaymentEnabled: true, advanceMinOrder: 2000 }, 1999), null);
  assert.deepEqual(advanceTerms({ advancePaymentEnabled: true }, 1001), {
    percent: 50,
    advanceAmount: 501,
    balanceDue: 500,
  });
  assert.equal(advanceTerms({ advancePaymentEnabled: true, advancePercent: 10 }, 1), null);

  const o = {
    items: [{ price: 1000, qty: 1 }],
    subtotal: 1000,
    deliveryFee: 100,
    discount: 0,
    total: 1100,
    paymentPlan: 'advance',
    advanceAmount: 550,
    balanceDue: 550,
  };
  assert.equal(amount(o), 55000);
  assert.equal(amount({ ...o, paymentPlan: 'full' }), 110000);
  assert.throws(() => amount({ ...o, advanceAmount: 1100, balanceDue: 0 }));
  assert.throws(() => amount({ ...o, advanceAmount: 600 }));
  assert.equal(amount({ ...o, balanceDue: 0, balanceCollected: 550 }), 55000);

  assert.equal(collected({ ...o, paymentStatus: 'advance_paid', orderStatus: 'confirmed' }), 550);
  assert.equal(collected({ ...o, paymentStatus: 'paid', orderStatus: 'delivered' }), 1100);
  assert.equal(collected({ ...o, paymentStatus: 'advance_paid', orderStatus: 'cancelled' }), 0);
  assert.equal(collected({ ...o, paymentStatus: 'refunded', orderStatus: 'cancelled' }), 0);
});
