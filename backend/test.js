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
  server = appFor(db, { secret }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1/';
  async function req(
    path,
    token,
    body,
    status = 200,
    method = body ? 'POST' : 'GET',
    type = 'application/json'
  ) {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': type, ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
    });
    const response = await res.json();
    assert.equal(res.status, status, path + ' ' + (response.error || ''));
    return response;
  }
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
  passed = true;
});
