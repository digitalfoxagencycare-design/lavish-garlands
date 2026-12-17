import { borzo } from './services/delivery/borzo.js';
import { shadowfax } from './services/delivery/shadowfax.js';
import { shiprocketQuick } from './services/delivery/shiprocketQuick.js';
import { rank, link } from './services/delivery/index.js';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import sharp from 'sharp';
import { database, validateUri } from './db.js';
import { seed } from './seed.js';
import { appFor } from './server.js';
import { photo } from './security.js';

test('Lavish D2C API lifecycle', async (t) => {
  const atlas = process.env.TEST_MONGO === '1';
  assert.throws(() => validateUri('mongodb+srv://example.mongodb.net/other', true));
  assert.throws(() => validateUri('mongodb+srv://example.mongodb.net/lavish_garlands_prod', true));
  const db = await database(atlas ? 'test' : 'memory');
  let passed = false,
    server;
  t.after(async () => {
    server?.close();
    await db.close(passed);
  });
  const admin = await seed(db, true);
  assert.equal(await seed(db, true), null);
  const secret = randomBytes(40).toString('hex');
  server = appFor(db, { secret, env: {} }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  let base = 'http://127.0.0.1:' + server.address().port + '/api/v1/';
  async function req(
    path,
    token,
    body,
    status = 200,
    method = body ? 'POST' : 'GET',
    type = 'application/json',
    extra = {}
  ) {
    const res = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': type,
        ...extra,
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
    });
    const response = await res.json();
    assert.equal(res.status, status, path + ' ' + (response.error || ''));
    return response;
  }
  const native = await fetch(base + 'products', {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://localhost',
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'Authorization',
    },
  });
  assert.equal(native.status, 204);
  assert.equal(native.headers.get('access-control-allow-origin'), 'https://localhost');
  const adminCors = await fetch(base + 'products', {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://admin.lavishgarlands.com',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'Authorization,Content-Type',
    },
  });
  assert.equal(adminCors.status, 204);
  assert.equal(
    adminCors.headers.get('access-control-allow-origin'),
    'https://admin.lavishgarlands.com'
  );
  assert.equal(
    (await fetch(base + 'products', { headers: { Origin: 'https://localhost.invalid' } })).status,
    403
  );
  const a = (await req('auth/login', null, admin)).token;
  const account = {
    name: 'Sample customer',
    phone: '9000000011',
    role: 'admin',
    password: randomBytes(12).toString('hex'),
    pin: '381274',
  };
  const customer = await req('auth/signup', null, account);
  const c = customer.token;
  assert.equal(customer.user.role, 'customer');
  assert.ok(!customer.user.passwordHash);
  const second = (await req('auth/signup', null, { ...account, phone: '9000000012' })).token;
  await req('auth/pin', null, { phone: account.phone, pin: account.pin });
  await req('admin/orders', c, undefined, 403);
  await req('orders', a, undefined, 403);
  await req('orders', 'invalid', undefined, 401);
  assert.equal(
    (await fetch(base + 'products', { headers: { Origin: 'https://not-allowed.invalid' } })).status,
    403
  );
  t.diagnostic('Password, PIN, role escalation, JWT and CORS verified');
  const { products, settings } = await req('catalog.json');
  assert.equal(products.length, 10);
  assert.equal((await req('serviceability?pincode=501301')).serviceable, true);
  assert.equal((await req('serviceability?pincode=110001')).serviceable, false);
  for (const fmt of ['jpeg', 'png', 'webp']) {
    const image = await sharp({
      create: { width: 10, height: 10, channels: 3, background: '#b21a43' },
    })
      .toFormat(fmt)
      .toBuffer();
    assert.ok(await photo(image));
  }
  for (const body of [
    Buffer.from('<svg onload="bad"></svg>'),
    Buffer.from('<html>bad</html>'),
    Buffer.from('ffd8ff0000000000000000000000', 'hex'),
  ])
    await req('admin/photos', a, body, 415, 'POST', 'image/jpeg');
  await req('admin/photos', a, Buffer.alloc(256001), 413, 'POST', 'image/png');
  const jpeg = await sharp({ create: { width: 6, height: 6, channels: 3, background: 'red' } })
    .jpeg()
    .toBuffer();
  const upload = await req('admin/photos', a, jpeg, 200, 'POST', 'image/jpeg');
  const pic = await fetch(new URL(upload.url, base));
  assert.equal(pic.headers.get('content-type'), 'image/jpeg');
  const product = await req('admin/products', a, {
    name: 'Lotus Pair',
    category: settings.categories[0],
    description: 'wedding',
    price: 300,
    images: [upload.url],
  });
  const url = 'admin/products/' + product._id;
  await req(url, c, { price: 1 }, 403, 'PATCH');
  await req(url, a, { price: 299 }, 200, 'PATCH');
  await req(url, a, undefined, 200, 'DELETE');
  await req('products/' + product._id, null, undefined, 404);
  t.diagnostic('Photo signatures, decoder, limit, product lifecycle and serviceability verified');
  const p = products.find((x) => x.price === 2499);
  const order = {
    deliveryDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    deliverySlot: settings.deliverySlots[0],
    deliveryAddress: {
      line1: 'Temple Road',
      area: 'Ghatkesar',
      city: 'Hyderabad',
      pincode: '501301',
    },
    items: [{ productId: p._id, price: p.price, qty: 2, customNote: 'Ivory' }],
    paymentMode: 'COD',
    saveAddress: true,
    requestKey: randomUUID(),
    total: 1,
  };
  await req('orders', c, { ...order, paymentMode: 'RAZORPAY' }, 409);
  await req(
    'orders',
    c,
    { ...order, deliveryAddress: { ...order.deliveryAddress, pincode: '110001' } },
    400
  );
  await req('orders', c, { ...order, deliveryDate: '2020-01-01' }, 400);
  await req('orders', c, { ...order, items: [{ ...order.items[0], price: 1 }] }, 409);
  const saved = await req('orders', c, order);
  assert.equal(saved.total, 4998);
  assert.equal(saved.deliveryFee, 0);
  assert.equal((await req('orders', c, order))._id, saved._id);
  assert.equal((await req('me', c)).addresses.length, 1);
  await req('orders/' + saved._id, second, undefined, 404);
  const change = (orderStatus, status = 200, cashCollected = false) =>
    req('admin/orders/' + saved._id, a, { orderStatus, cashCollected }, status, 'PATCH');
  await change('delivered', 409);
  await change('confirmed');
  await change('confirmed', 409);
  await change('crafting');
  await change('out_for_delivery');
  assert.equal((await req('admin/dashboard', a)).outForDelivery, 1);
  await change('delivered', 400);
  await change('delivered', 200, true);
  await change('cancelled', 409);
  const completed = await req('orders/' + saved._id, c);
  assert.equal(completed.statusHistory.length, 5);
  assert.equal(completed.paymentStatus, 'paid');
  assert.deepEqual(await req('admin/dashboard', a), {
    todayOrders: 1,
    todayRevenue: 4998,
    pendingCrafting: 0,
    outForDelivery: 0,
    delivered: 1,
    totalRevenue: 4998,
    balanceOutstanding: 0,
    todayDeliveries: 0,
    upcomingDeliveries: 0,
    lowStockProducts: 0,
    disabledProducts: 1,
  });
  assert.equal(
    (await req('admin/orders?status=delivered&date=' + order.deliveryDate, a)).length,
    1
  );
  assert.equal((await req('admin/customers', a)).length, 2);
  await req('admin/settings', a, { deliveryFee: 160 }, 200, 'PATCH');
  assert.ok((await req('admin/audit', a)).some((row) => row.action === 'settings.update'));
  t.diagnostic(
    'Order pricing, address, isolation, idempotency, timeline, payments and KPIs verified'
  );
  for (let i = 0; i < 3; i++)
    await req('auth/pin', null, { phone: account.phone, pin: '000000' }, 401);
  await req('auth/pin', null, { phone: account.phone, pin: '000000' }, 429);

  const hook = randomBytes(32).toString('hex'),
    token = randomUUID();
  const env = { RAZORPAY_WEBHOOK_SECRET: hook, DELIVERY_WEBHOOK_SECRET: token };
  await new Promise((resolve) => server.close(resolve));
  server = appFor(db, { secret, sandbox: true, env }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port + '/api/v1/';
  const online = () =>
    req('orders', c, { ...order, requestKey: randomUUID(), paymentMode: 'RAZORPAY' });
  const pay = 'payments/razorpay/';
  const make = async () => {
    const { _id: orderId } = await online();
    await req(pay + 'create-order', second, { orderId }, 404);
    const data = await req(pay + 'create-order', c, { orderId, amount: 1 });
    assert.equal(data.amount, 499800);
    assert.equal(data.mode, 'mock');
    assert.deepEqual(await req(pay + 'create-order', c, { orderId }), data);
    return { orderId, ...data };
  };
  const proof = await make();
  const adminPath = 'admin/orders/' + proof.orderId;
  await req(adminPath, a, { orderStatus: 'confirmed' }, 409, 'PATCH');
  await req(pay + 'verify', c, { ...proof, razorpay_signature: 'a'.repeat(64) }, 403);
  await req(pay + 'verify', c, { ...proof, razorpay_signature: '00' }, 403);
  await req(pay + 'verify', c, { ...proof, razorpay_order_id: 'order_fake' }, 400);
  await req(pay + 'verify', second, proof, 404);
  assert.equal((await req(pay + 'verify', c, proof)).orderStatus, 'confirmed');
  assert.equal((await req(pay + 'verify', c, proof)).statusHistory.length, 2);
  await req(adminPath + '/refund', c, {}, 403);
  async function race(path, body) {
    const res = await Promise.all(
      [1, 2].map(() =>
        fetch(base + path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + a },
          body: JSON.stringify(body),
        })
      )
    );
    assert.deepEqual(res.map((x) => x.status).sort(), [200, 409]);
    return res.find((x) => x.ok).json();
  }
  const refund = await race(adminPath + '/refund', {});
  assert.equal(refund.paymentStatus, 'refunded');
  assert.equal((await req(pay + 'verify', c, proof)).paymentStatus, 'refunded');
  await req(adminPath + '/refund', a, {}, 409);
  assert.equal(
    (await req('admin/orders/' + saved._id + '/refund', a, {})).paymentStatus,
    'refunded'
  );
  t.diagnostic('Checkout HMAC, ownership, replay and concurrent full refund verified');
  const data = await make(),
    orderId = data.orderId;
  const event = async (event, status = 200, key = hook, overrides = {}) => {
    const entity = {
      id: data.razorpay_payment_id,
      order_id: data.razorpay_order_id,
      amount: data.amount,
      currency: 'INR',
      status: event.split('.')[1],
      ...overrides,
    };
    const raw = Buffer.from(
      JSON.stringify({ event, payload: { [event.split('.')[0]]: { entity } } }, null, 2)
    );
    const sig = createHmac('sha256', key).update(raw).digest('hex');
    await req(pay + 'webhook', null, raw, status, 'POST', 'application/json', {
      'X-Razorpay-Signature': sig,
    });
  };
  await event('payment.captured', 403, randomUUID());
  await event('payment.captured', 409, hook, { amount: 1 });
  await event('payment.failed');
  await event('payment.captured');
  await event('payment.captured');
  await event('payment.failed');
  const track = 'orders/' + orderId + '/track';
  const captured = await req(track, c);
  assert.equal(captured.paymentStatus, 'paid');
  assert.equal(captured.statusHistory.length, 2);
  assert.equal(
    (await req('admin/audit', a)).filter(
      (x) => x.action === 'payment.captured' && x.subject === captured.orderNumber
    ).length,
    1
  );
  await req(track, second, undefined, 404);
  await req('admin/integrations', c, undefined, 403);
  const config = await req('admin/integrations', a);
  assert.equal(config.razorpay, 'mock');
  assert.ok(!JSON.stringify(config).includes(token));
  const path = 'admin/orders/' + orderId;
  await req('delivery/quote', second, { orderId }, 404);
  const { quotes } = await req('delivery/quote', a, { orderId });
  assert.deepEqual(
    quotes.map((x) => x.provider),
    ['borzo', 'shiprocket_quick', 'shadowfax']
  );
  assert.equal(
    (await req('delivery/quote', c, { orderId, sort: 'fastest' })).quotes[0].provider,
    'shadowfax'
  );
  const ride = { provider: 'borzo', testRide: true };
  await req(path + '/dispatch', a, ride, 409);
  await req(path, a, { orderStatus: 'crafting' }, 200, 'PATCH');
  await req(path + '/dispatch', c, ride, 403);
  await req(path + '/dispatch', a, { provider: 'borzo' }, 409);
  const shipped = await race(path + '/dispatch', ride);
  assert.equal(shipped.orderStatus, 'out_for_delivery');
  await req(path + '/dispatch', a, { provider: 'self_delivery' }, 409);
  const delivery = (status, expected = 200, key = token) =>
    req(
      'delivery/webhook/borzo',
      null,
      { trackingId: shipped.courierTrackingId, status, riderName: 'Test rider' },
      expected,
      'POST',
      'application/json',
      { 'X-Delivery-Token': key }
    );
  await delivery('delivered', 403, 'wrong');
  for (const state of ['rider_assigned', 'picked_up', 'in_transit', 'delivered']) {
    await delivery(state);
    await delivery(state);
    assert.equal((await req(track, c)).courierStatus, state);
  }
  await delivery('picked_up');
  await delivery('cancelled');
  const final = await req(track, c);
  assert.equal(final.orderStatus, 'delivered');
  assert.equal(final.courierHistory.length, 5);
  assert.equal(final.riderName, 'Test rider');
  for (let i = 0; i < 2; i++)
    await event('refund.processed', 200, hook, {
      payment_id: data.razorpay_payment_id,
      id: 'rfnd_one',
    });
  assert.equal((await req(track, c)).paymentStatus, 'refunded');
  t.diagnostic(
    'Raw webhook HMAC, duplicates, delayed events, quotes, dispatch and delivery verified'
  );
  await new Promise((resolve) => server.close(resolve));

  const testEnv = {
    ...env,
    RAZORPAY_KEY_ID: 'rzp_test_' + randomUUID(),
    RAZORPAY_KEY_SECRET: randomUUID(),
  };
  let refunds = 0,
    capturedFlag = false;
  const localFetch = fetch;
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    if (url.startsWith(base)) return localFetch(url, opts);
    assert.ok(url.startsWith('https://api.razorpay.com/v1/'));
    assert.equal(
      opts.headers.Authorization,
      'Basic ' +
        Buffer.from(testEnv.RAZORPAY_KEY_ID + ':' + testEnv.RAZORPAY_KEY_SECRET).toString('base64')
    );
    if (url.endsWith('/orders')) {
      const row = JSON.parse(opts.body);
      assert.equal(row.amount, 499800);
      return Response.json({ ...row, id: 'order_test123' });
    }
    if (url.endsWith('/payments/pay_test123')) {
      return Response.json({
        id: 'pay_test123',
        order_id: 'order_test123',
        status: capturedFlag ? 'captured' : 'authorized',
        amount: 499800,
        currency: 'INR',
      });
    }
    assert.ok(url.endsWith('/payments/pay_test123/refund'));
    assert.ok(opts.headers['X-Refund-Idempotency'].startsWith('refund-'));
    refunds++;
    return Response.json({
      id: 'rfnd_test123',
      payment_id: 'pay_test123',
      amount: 499800,
      currency: 'INR',
      status: 'processed',
    });
  });
  server = appFor(db, { secret, env: testEnv }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port + '/api/v1/';
  const id = (await online())._id;
  const remote = await req(pay + 'create-order', c, { orderId: id });
  assert.equal(remote.mode, 'test');
  assert.ok(!remote.razorpay_signature);
  const signed = {
    orderId: id,
    razorpay_order_id: remote.razorpay_order_id,
    razorpay_payment_id: 'pay_test123',
    razorpay_signature: createHmac('sha256', testEnv.RAZORPAY_KEY_SECRET)
      .update('order_test123|pay_test123')
      .digest('hex'),
  };
  await req(pay + 'verify', c, signed, 409);
  capturedFlag = true;
  assert.equal((await req(pay + 'verify', c, signed)).paymentStatus, 'paid');
  await race('admin/orders/' + id + '/refund', {});
  assert.equal(refunds, 1);
  t.diagnostic('REST test transport, capture gating and single outbound refund verified');
  await t.test('WhatsApp checkout, stock, customer history and paid revenue', async () => {
    const phone = '9000000047';
    const directory = () => req('admin/customers?phone=' + phone, a);
    const stock = async () => (await req('products/' + p._id, null)).stockQty;
    const before = await stock();
    assert.deepEqual(await directory(), []);
    const payload = {
      ...order,
      source: 'whatsapp',
      customerName: 'Anu',
      customerPhone: '+91' + phone,
      customNotes: 'Gold ribbon',
      paymentMethod: 'upi',
      requestKey: randomUUID(),
    };
    await req('admin/orders', c, payload, 403);
    const row = await req('admin/orders', a, payload);
    assert.equal(row.paymentStatus, 'pending');
    assert.equal(row.customNotes, payload.customNotes);
    assert.equal((await req('admin/orders', a, payload))._id, row._id);
    assert.equal(await stock(), before - 2);
    const [customer] = await directory();
    assert.equal(customer._id, row.customerId);
    assert.equal(customer.totalOrders, 1);
    assert.equal(customer.totalSpent, 0);
    const history = await req('admin/orders?source=whatsapp&customerId=' + customer._id, a);
    assert.deepEqual(
      history.map((x) => x._id),
      [row._id]
    );
    const payPath = 'admin/orders/' + row._id + '/payment';
    const paid = await req(payPath, a, { paymentStatus: 'paid' }, 200, 'PATCH');
    assert.equal(paid.paymentStatus, 'paid');
    await req(payPath, a, { paymentStatus: 'pending' }, 409, 'PATCH');
    assert.equal((await directory())[0].totalSpent, row.total);
    const report = await req('admin/analytics', a);
    assert.equal(report.sources.find((x) => x.name === 'whatsapp').revenue, row.total);
    const walk = await req('admin/orders', a, {
      ...payload,
      source: 'walkin',
      requestKey: randomUUID(),
    });
    assert.equal(walk.customerId, customer._id);
    assert.equal((await directory())[0].totalOrders, 2);
    assert.equal(await stock(), before - 4);
    const signup = await req('auth/signup', null, { ...account, phone });
    assert.deepEqual(await req('orders', signup.token), []);
    const customers = await directory();
    assert.equal(customers.length, 1);
    assert.equal(customers[0].totalOrders, 2);
    assert.equal((await req('admin/orders?customerId=' + signup.user._id, a)).length, 2);
  });

  await t.test('Flower quantities, usage, wastage and low stock', async () => {
    const path = 'admin/inventory';
    const item = await req(path, a, { name: 'Jasmine', unit: 'kg', qty: 1, minQty: 0.5 });
    const move = (type, qty, code = 200) =>
      req(path, a, { itemId: item._id, type, qty }, code, 'PATCH');
    assert.equal((await move('in', 0.25)).currentQty, 1.25);
    await move('wastage', -1, 400);
    await move('wastage', 1.26, 409);
    await move('used', 0.5);
    assert.equal((await move('wastage', 0.25)).currentQty, 0.5);
    const low = (await req(path + '?low=true', a)).find((x) => x._id === item._id);
    assert.equal(low.movements.length, 4);
    assert.equal(low.currentQty, 0.5);
  });

  await t.test('Vendor balances, payment retries and overpayment protection', async () => {
    const path = 'admin/vendors';
    const vendor = await req(path, a, {
      name: 'Rose Farm',
      category: 'Roses',
      phone: '9000000048',
    });
    const purchases = path + '/' + vendor._id + '/purchases';
    const bill = await req(purchases, a, {
      date: '2025-01-01',
      itemsSummary: 'Pink roses',
      totalAmount: 900.55,
      paidAmount: 100.25,
      paymentMode: 'cash',
    });
    assert.equal(bill.balanceDue, 800.3);
    const payment = 'admin/vendor-purchases/' + bill._id + '/pay';
    const body = { requestKey: randomUUID(), amount: 300.1, paymentMode: 'upi' };
    for (let i = 0; i < 2; i++)
      assert.equal((await req(payment, a, body, 200, 'PATCH')).balanceDue, 500.2);
    await req(payment, a, { amount: 500.21 }, 409, 'PATCH');
    assert.equal((await req(purchases, a))[0].paidAmount, 400.35);
    assert.equal((await req(path, a)).find((v) => v._id === vendor._id).balanceDue, 500.2);
    assert.equal((await req('admin/analytics', a)).due, 500.2);
  });

  passed = true;
});

test('Quotes start concurrently and tolerate an unavailable carrier', async () => {
  let started = 0;
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const providers = Object.fromEntries(
    ['borzo', 'shadowfax', 'shiprocket_quick'].map((k, i) => [
      k,
      {
        mode: 'live',
        async quote() {
          started++;
          await gate;
          if (i === 1) throw Error();
          return { fee: 100 - i, deliveryEta: 20 + i };
        },
      },
    ])
  );
  const pending = rank(providers, {});
  assert.equal(started, 3);
  release();
  const rows = await pending;
  assert.equal(rows[0].fee, 98);
  assert.equal(rows[2].available, false);
});

test('Configured courier payloads and contract rate selection', async () => {
  const pickup = {
    name: 'Store',
    address: 'Ghatkesar',
    city: 'Hyderabad',
    lat: 17.45,
    lng: 78.68,
    pincode: '501301',
    phone: '9000000000',
  };
  const ctx = {
    pickup,
    drop: { ...pickup, lat: 17.43 },
    cod: true,
    o: {
      orderNumber: 'LG-TEST',
      total: 300,
      subtotal: 300,
      discount: 0,
      deliveryFee: 0,
      items: [{ name: 'Jasmine', qty: 1, price: 300, productId: 'sample' }],
    },
  };
  const token = randomUUID();
  const b = borzo({ BORZO_AUTH_TOKEN: token }, async (url, body, h) => {
    assert.equal(h['X-DV-Auth-Token'], token);
    assert.equal(body.points[1].taking_amount, '300');
    return {
      is_successful: true,
      order: { payment_amount: '70', points: [{}, {}], order_id: 123 },
    };
  });
  assert.equal((await b.quote(ctx)).fee, '70');
  assert.equal((await b.book(ctx)).id, 123);
  const s = shadowfax(
    {
      SHADOWFAX_API_KEY: token,
      SHADOWFAX_CLIENT_CODE: 'test',
      SHADOWFAX_ORIGIN: 'https://hlbackend.staging.shadowfax.in',
    },
    async (url, body, h, method) => {
      assert.equal(h.Authorization, 'Token ' + token);
      if (method === 'PUT') {
        assert.equal(body.drop_latitude, '17.43');
        return { serviceable: true, delivery_cost: 82, pickup_eta: 7, drop_eta: 29 };
      }
      assert.equal(body.order_details.paid, 'false');
      return { data: { sfx_order_id: 321 } };
    }
  );
  assert.equal((await s.quote(ctx)).fee, 82);
  assert.equal((await s.book(ctx)).id, 321);
  const q = shiprocketQuick(
    {
      SHIPROCKET_TOKEN: token,
      SHIPROCKET_QUICK_COURIER_ID: '9',
      SHIPROCKET_PICKUP_LOCATION: 'store',
    },
    async (url, body, h) => {
      assert.equal(h.Authorization, 'Bearer ' + token);
      if (url.includes('serviceability'))
        return {
          data: {
            available_courier_companies: [
              { courier_company_id: 5, rate: 20 },
              { courier_company_id: 9, rate: 90 },
            ],
          },
        };
      if (url.includes('adhoc')) return { shipment_id: 11 };
      if (url.includes('awb')) {
        assert.equal(body.courier_id, 9);
        return { response: { data: { awb_code: 'AWB123' } } };
      }
      assert.deepEqual(body.shipment_id, [11]);
      return { pickup_status: 1 };
    }
  );
  assert.equal((await q.quote(ctx)).fee, 90);
  assert.equal((await q.book(ctx)).id, 'AWB123');
});

test('Courier tracking links must be plain HTTPS URLs', () => {
  assert.equal(link('https://track.example.com/r/1?x=2'), 'https://track.example.com/r/1?x=2');
  for (const bad of [
    'http://track.example.com',
    'javascript:alert(1)',
    'https://user:pw@track.example.com',
    'https://a.com/"onmouseover="x',
    'https://a.com/<script>',
    'https://a b.com',
    'https://' + 'a'.repeat(500),
    'https://',
    42,
  ])
    assert.equal(link(bad), undefined, String(bad));
});

test('A failed gateway refund is released for an idempotent retry', async (t) => {
  const db = await database('memory');
  const admin = await seed(db, true);
  const secret = randomBytes(40).toString('hex');
  const keySecret = randomBytes(16).toString('hex');
  const env = {
    RAZORPAY_KEY_ID: ['rzp', 'test', 'fixture'].join('_'),
    RAZORPAY_KEY_SECRET: keySecret,
    RAZORPAY_WEBHOOK_SECRET: randomBytes(16).toString('hex'),
  };
  const server = appFor(db, { secret, env }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const realFetch = globalThis.fetch;
  const gateway = [];
  let refundFails = true;
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith('https://api.razorpay.com/v1/')) return realFetch(url, init);
    const path = String(url).slice('https://api.razorpay.com/v1/'.length);
    const body = init.body ? JSON.parse(init.body) : {};
    gateway.push({ path, headers: init.headers });
    const reply = (status, json) => new Response(JSON.stringify(json), { status });
    if (path === 'orders') return reply(200, { ...body, id: 'order_TEST1' });
    if (path === 'payments/pay_TEST1')
      return reply(200, {
        id: 'pay_TEST1',
        order_id: 'order_TEST1',
        currency: 'INR',
        amount: gateway.amount,
        status: 'captured',
      });
    if (path === 'payments/pay_TEST1/refund') {
      if (refundFails) return reply(500, {});
      return reply(200, {
        id: 'rfnd_TEST1',
        payment_id: 'pay_TEST1',
        amount: body.amount,
        currency: 'INR',
        status: 'processed',
      });
    }
    return reply(404, {});
  };
  t.after(async () => {
    globalThis.fetch = realFetch;
    server.close();
    await db.close();
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1/';
  const call = async (path, token, body, method = body ? 'POST' : 'GET') => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json() };
  };
  const login = await fetch(base + 'auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(admin),
  });
  const a = (await login.json()).token;
  const signup = await fetch(base + 'auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Buyer',
      phone: '9000000021',
      password: randomBytes(12).toString('hex'),
    }),
  });
  const c = (await signup.json()).token;
  const { products, settings } = await (await fetch(base + 'catalog.json')).json();
  const p = products.find((x) => x.price === 2499);
  const placed = await call('orders', c, {
    deliveryDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    deliverySlot: settings.deliverySlots[0],
    deliveryAddress: {
      line1: 'Temple Road',
      area: 'Ghatkesar',
      city: 'Hyderabad',
      pincode: '501301',
    },
    items: [{ productId: p._id, price: p.price, qty: 1 }],
    paymentMode: 'RAZORPAY',
    requestKey: randomUUID(),
  });
  assert.equal(placed.status, 200);
  const orderId = placed.json._id;
  const pay = 'payments/razorpay/';
  const created = await call(pay + 'create-order', c, { orderId, amount: 1 });
  assert.equal(created.status, 200);
  // The amount sent to the gateway comes from the database, never from the client.
  assert.equal(gateway[0].path, 'orders');
  gateway.amount = created.json.amount;
  assert.equal(created.json.amount, placed.json.total * 100);
  const signature = createHmac('sha256', keySecret).update('order_TEST1|pay_TEST1').digest('hex');
  const verified = await call(pay + 'verify', c, {
    orderId,
    razorpay_order_id: 'order_TEST1',
    razorpay_payment_id: 'pay_TEST1',
    razorpay_signature: signature,
  });
  assert.equal(verified.json.paymentStatus, 'paid');
  const refund = 'admin/orders/' + orderId + '/refund';
  assert.equal((await call(refund, c, {})).status, 403);
  assert.equal((await call(refund, a, {})).status, 502);
  const stuck = await call('admin/orders', a);
  assert.equal(stuck.json.find((o) => o._id === orderId).refundState, undefined);
  refundFails = false;
  const retried = await call(refund, a, {});
  assert.equal(retried.status, 200);
  assert.equal(retried.json.paymentStatus, 'refunded');
  const sent = gateway.filter((g) => g.path.endsWith('/refund'));
  assert.equal(sent.length, 2);
  assert.ok(sent.every((g) => g.headers['X-Refund-Idempotency'] === 'refund-' + orderId));
  assert.equal((await call(refund, a, {})).status, 409);
});

test('Login rate limits are per client IP behind trusted proxies', async (t) => {
  const db = await database('memory');
  const secret = randomBytes(40).toString('hex');
  assert.throws(() => appFor(db, { secret, env: { TRUST_PROXY_HOPS: 'x' } }));
  const server = appFor(db, { secret, env: { TRUST_PROXY_HOPS: '1' } }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.close();
    await db.close();
  });
  const login = async (ip) =>
    (
      await fetch('http://127.0.0.1:' + server.address().port + '/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
        body: JSON.stringify({ phone: '9000000099', password: 'wrong-password-123' }),
      })
    ).status;
  for (let i = 0; i < 8; i++) assert.equal(await login('203.0.113.1'), 401);
  assert.equal(await login('203.0.113.1'), 429);
  assert.equal(await login('203.0.113.2'), 401);
});
