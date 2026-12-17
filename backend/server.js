import { operations } from './operations.js';
import { payments } from './services/razorpay.js';
import { delivery } from './services/delivery/index.js';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { database } from './db.js';
import { seed } from './seed.js';
import { check, hash, verify, text, photo } from './security.js';
import {
  settings,
  place,
  advance,
  product,
  configure,
  metrics,
  audit,
  zoneFor,
  rider,
  publicOrder,
  collected,
  collectBalance,
} from './commerce.js';
import { slots, steps } from './models.js';
const safe = ({ _id, name, email, phone, role, addresses, isActive }) => ({
  _id,
  name,
  email,
  phone,
  role,
  addresses,
  isActive,
});
const authLimit = (limit, windowMs = 900000) =>
  rateLimit({
    limit,
    windowMs,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many attempts. Try again later.' },
  });
const validId = (v) => check(typeof v === 'string' && /^[a-f0-9]{24}$/.test(v), 'Invalid ID');
export function appFor(
  db,
  {
    secret = process.env.JWT_SECRET,
    origin = process.env.ALLOWED_ORIGINS ||
      process.env.WEB_ORIGIN ||
      'https://lavishgarlands.com,https://admin.lavishgarlands.com',
    clock = () => new Date(),
    env = process.env,
    sandbox = false,
  } = {}
) {
  check(secret?.length >= 32 && !secret.startsWith('<'), 'Set JWT_SECRET');
  const allowedOrigins = new Set(
    [
      ...(Array.isArray(origin) ? origin : String(origin).split(',')),
      ...String(env.ALLOWED_ORIGINS || '').split(','),
      'https://localhost',
    ]
      .map((v) => v.trim())
      .filter(Boolean)
  );
  const app = express(),
    api = express.Router();
  app.disable('x-powered-by');
  // Hops between the API and the real client (Cloudflare Worker -> Cloud Run -> API = 2).
  const hops = env.TRUST_PROXY_HOPS ?? (process.env.NODE_ENV === 'production' ? '2' : '0');
  check(/^\d$/.test(String(hops)), 'TRUST_PROXY_HOPS must be a number from 0 to 9');
  app.set('trust proxy', Number(hops) || false);
  app.get(['/health', '/healthz'], (req, res) => res.type('text').send('ok'));
  app.use('/api/v1', api);
  api.use(
    helmet(),
    cors({
      origin: (value, cb) =>
        !value || allowedOrigins.has(value)
          ? cb(null, true)
          : cb(Object.assign(Error('Origin refused'), { status: 403 })),
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
    authLimit(300, 60000),
    (req, res, next) => {
      res.set('Cache-Control', 'no-store');
      next();
    },
    express.json({
      limit: '48kb',
      inflate: false,
      verify(req, _res, bytes) {
        req.rawBody = bytes;
      },
    })
  );
  api.get(['/health', '/healthz'], (req, res) => res.type('text').send('ok'));
  api.use('/auth', authLimit(20));
  api.use(['/auth/otp', '/auth/pin'], authLimit(4));
  api.post(['/auth/login', '/auth/pin', '/auth/signup'], authLimit(8), async (req, res) => {
    const b = req.body ?? {},
      phone = text(b.phone, 10),
      signup = req.path.endsWith('signup'),
      pin = req.path.endsWith('pin');
    check(/^[6-9]\d{9}$/.test(phone), 'Enter a valid phone number');
    const value = text(pin ? b.pin : b.password, 128);
    check(pin ? /^\d{6}$/.test(value) : value.length >= 10, 'Use at least 10 password characters');
    const user = await db.run(async (r) => {
      const old = await r.one('User', { phone });
      if (signup) {
        check(!old, 'Account already exists', 409);
        const email = text(b.email ?? '', 150, false);
        check(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Invalid email');
        if (b.pin)
          check(typeof b.pin === 'string' && /^\d{6}$/.test(b.pin), 'Choose a six-digit PIN');
        const created = await r.save('User', {
          phone,
          email,
          name: text(b.name),
          passwordHash: await hash(value),
          pinHash: b.pin ? await hash(b.pin) : undefined,
          role: 'customer',
        });
        await audit(r, created, 'signup', created._id);
        return created;
      }
      const ok = await verify(value, pin ? old?.pinHash : old?.passwordHash);
      if (!ok || !old?.isActive || (pin && old.role !== 'customer')) {
        await audit(r, old, 'login.failed', old?._id);
        return null;
      }
      await audit(r, old, 'login', old._id);
      return old;
    });
    check(user, 'Invalid credentials', 401);
    res.json({
      user: safe(user),
      token: jwt.sign({ sub: user._id, role: user.role }, secret, {
        algorithm: 'HS256',
        expiresIn: user.role === 'admin' ? '4h' : '12h',
        issuer: 'lavish-garlands-api',
        audience: 'lavish-web',
      }),
    });
  });
  function guard(role) {
    return async (req, res, next) => {
      let token;
      try {
        token = jwt.verify(req.get('authorization')?.match(/^Bearer (.+)$/)?.[1], secret, {
          algorithms: ['HS256'],
          issuer: 'lavish-garlands-api',
          audience: 'lavish-web',
        });
      } catch {
        check(false, 'Please sign in', 401);
      }
      const user = await db.run((r) => r.one('User', { _id: token.sub, isActive: true }));
      check(user && token.role === user.role, 'Please sign in', 401);
      check(!role || user.role === role, 'Access denied', 403);
      req.user = user;
      next();
    };
  }
  function route(method, path, role, fn) {
    api[method](path, ...(role ? [guard(role === 'both' ? null : role)] : []), async (req, res) => {
      if (req.params.id) validId(req.params.id);
      res.json(await db.run((r) => fn(r, req.user, req.body ?? {}, req.params.id, req.query)));
    });
  }
  const services = {
    db,
    guard,
    env,
    sandbox: sandbox && process.env.NODE_ENV !== 'production',
    async order(r, user, id) {
      validId(id);
      const row = await r.one('Order', {
        _id: id,
        ...(user.role === 'admin' ? {} : { customerId: user._id }),
      });
      check(row, 'Order not found', 404);
      return row;
    },
    post(path, role, fn) {
      api.post(path, guard(role), authLimit(40, 60000), async (req, res) =>
        res.json(await fn({ user: req.user, body: req.body ?? {}, params: req.params }))
      );
    },
  };
  const paymentMode = payments(api, services);
  delivery(api, services, paymentMode);
  operations(route, clock, paymentMode);
  route('get', '/me', 'both', (r, u) => safe(u));
  route('get', '/catalog.json', null, async (r) => ({
    online: true,
    paymentMode,
    settings: await settings(r),
    products: await r.find('Product', { isActive: true }),
  }));
  route('get', '/products', null, (r) => r.find('Product', { isActive: true }));
  route('get', '/products/:id', null, async (r, u, b, id) => {
    const item = await r.one('Product', { _id: id, isActive: true });
    check(item, 'Not found', 404);
    return item;
  });
  route('get', '/serviceability', null, async (r, u, b, id, q) => {
    const s = await settings(r);
    const serviceable = typeof q.pincode === 'string' && s.pincodes.includes(q.pincode);
    const area = serviceable ? zoneFor(s, q.pincode) : { zone: null, fee: s.deliveryFee };
    return {
      serviceable,
      zone: area.zone,
      deliveryFee: area.fee,
      freeDeliveryThreshold: s.freeDeliveryThreshold,
      sameDayCutoff: s.sameDayCutoff || null,
      blockedDates: s.blockedDates ?? [],
    };
  });
  route('post', '/orders', 'customer', (r, u, b) => place(r, u, b, clock(), paymentMode));
  route('get', '/orders', 'customer', (r, u) => r.find('Order', { customerId: u._id }));
  route('get', '/orders/:id', 'customer', async (r, u, b, id) => {
    const row = await r.one('Order', { _id: id, customerId: u._id });
    check(row, 'Not found', 404);
    return row;
  });
  // Public order lookup: both the order number and the customer phone must match.
  api.get('/track', authLimit(30), async (req, res) => {
    const number = String(req.query.order ?? '')
      .trim()
      .toUpperCase();
    const phone = String(req.query.phone ?? '')
      .replace(/[ -]/g, '')
      .replace(/^\+?91(?=\d{10}$)/, '');
    check(/^LG-[A-Z0-9]{14}$/.test(number) && /^[6-9]\d{9}$/.test(phone), 'Check order and phone');
    const row = await db.run((r) => r.one('Order', { orderNumber: number }));
    check(row && row.customerPhone === phone, 'No order matches these details', 404);
    res.json(publicOrder(row));
  });
  route('get', '/admin/dashboard', 'admin', async (r) =>
    metrics(await r.find('Order'), clock(), await r.find('Product'))
  );
  route('get', '/admin/orders', 'admin', async (r, u, b, id, q) => {
    const filter = {};
    const pickOne = (v, allowed, name) => {
      check(allowed.includes(v), 'Unknown ' + name);
      return v;
    };
    if (q.status) filter.orderStatus = pickOne(q.status, [...steps, 'cancelled'], 'status');
    if (q.date) filter.deliveryDate = text(q.date, 10);
    if (q.payment)
      filter.paymentStatus = pickOne(
        q.payment,
        ['pending', 'advance_paid', 'paid', 'refunded'],
        'payment'
      );
    if (q.mode) filter.paymentMode = pickOne(q.mode, ['COD', 'RAZORPAY'], 'payment mode');
    if (q.slot) filter.deliverySlot = pickOne(q.slot, slots, 'slot');
    if (q.customerId) {
      validId(q.customerId);
      const contact =
        (await r.one('Customer', { _id: q.customerId })) ??
        (await r.one('User', { _id: q.customerId, role: 'customer' }));
      if (!contact) return [];
      filter.customerPhone = contact.phone;
    }
    const rows = await r.find('Order', filter);
    return q.source ? rows.filter((o) => o.source === q.source) : rows;
  });
  route('patch', '/admin/orders/:id', 'admin', async (r, u, b, id) => {
    const row = await r.one('Order', { _id: id });
    check(row, 'Order not found', 404);
    return advance(r, u, row, b);
  });
  // Assign or update the in-house driver while an order is being prepared or delivered.
  route('patch', '/admin/orders/:id/rider', 'admin', async (r, u, b, id) => {
    const row = await r.one('Order', { _id: id });
    check(row, 'Order not found', 404);
    check(
      ['confirmed', 'crafting', 'out_for_delivery'].includes(row.orderStatus) &&
        (!row.courierMode || row.courierMode === 'self'),
      'Rider details apply to in-house delivery before completion',
      409
    );
    const updated = await r.save(
      'Order',
      { ...row, ...rider(b) },
      { orderStatus: row.orderStatus }
    );
    await audit(r, u, 'order.rider', row.orderNumber, { riderName: updated.riderName });
    return updated;
  });
  // "Mark Balance Collected" for an advance order: the rest was paid offline.
  route('post', '/admin/orders/:id/balance', 'admin', async (r, u, b, id) => {
    const row = await r.one('Order', { _id: id });
    check(row, 'Order not found', 404);
    check(
      row.orderStatus !== 'cancelled' && !row.refundState && !row.dispatchPending,
      'Balance cannot be collected for this order',
      409
    );
    const balance = row.balanceDue;
    const updated = await r.save('Order', collectBalance(row, b.method ?? 'cash', clock()), {
      paymentStatus: 'advance_paid',
    });
    await audit(r, u, 'order.balance', row.orderNumber, {
      amount: balance,
      method: b.method ?? 'cash',
    });
    return updated;
  });
  route('get', '/admin/customers', 'admin', async (r, u, b, id, q) => {
    // Only admin views consolidate by phone. Customer routes always require the signed-in ID.
    const filter = q.phone ? { phone: text(q.phone, 10) } : {};
    const contacts = await r.find('Customer', filter);
    const users = await r.find('User', { role: 'customer', ...filter });
    const customers = [...new Map([...contacts, ...users].map((v) => [v.phone, v])).values()];
    const sums = new Map();
    for (const o of await r.find('Order', filter.phone ? { customerPhone: filter.phone } : {})) {
      const stats = sums.get(o.customerPhone) ?? { totalOrders: 0, totalSpent: 0 };
      stats.totalOrders++;
      stats.totalSpent += collected(o);
      sums.set(o.customerPhone, stats);
    }
    return customers.map((v) => ({
      ...safe(v),
      canPayOnline: !!(v.isActive && paymentMode !== 'disabled'),
      totalOrders: 0,
      totalSpent: 0,
      ...sums.get(v.phone),
    }));
  });
  route('get', '/admin/products', 'admin', (r) => r.find('Product'));
  for (const method of ['post', 'patch', 'delete']) {
    route(
      method,
      '/admin/products' + (method === 'post' ? '' : '/:id'),
      'admin',
      async (r, u, b, id) => {
        const old = id ? await r.one('Product', { _id: id }) : {};
        check(old, 'Product not found', 404);
        const row = await r.save(
          'Product',
          await product(r, method === 'delete' ? { isActive: false } : b, old)
        );
        await audit(r, u, 'product.' + method, row._id, {
          price: row.price,
          isActive: row.isActive,
        });
        return row;
      }
    );
  }
  route('get', '/admin/settings', 'admin', (r) => settings(r));
  route('patch', '/admin/settings', 'admin', async (r, u, b) => {
    const config = configure(await settings(r), b);
    check(
      (await r.find('Product', { isActive: true })).every((p) =>
        config.categories.includes(p.category)
      ),
      'Move active products before removing a category',
      409
    );
    const saved = await r.save('StoreSettings', config);
    await audit(r, u, 'settings.update', saved._id);
    return saved;
  });
  route('get', '/admin/audit', 'admin', async (r) => (await r.find('Audit')).slice(-100).reverse());
  api.post(
    '/admin/photos',
    guard('admin'),
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: 250 * 1024 }),
    async (req, res) => {
      const content = await photo(req.body);
      const row = await db.run(async (r) => {
        const saved = await r.save('Photo', { content });
        await audit(r, req.user, 'photo.upload', saved._id);
        return saved;
      });
      res.json({ url: '/api/v1/photos/' + row._id });
    }
  );
  api.get('/photos/:id', async (req, res) => {
    validId(req.params.id);
    const row = await db.run((r) => r.one('Photo', { _id: req.params.id }));
    check(row, 'Not found', 404);
    res.type('image/jpeg').send(Buffer.from(row.content, 'base64'));
  });
  api.use((req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((e, req, res, next) => {
    if (res.headersSent) return next(e);
    const code = e.code === 11000 ? 409 : e.name === 'ValidationError' ? 400 : e.status || 500;
    res.status(code).json({
      error:
        code === 409 && e.code === 11000
          ? 'Duplicate entry. Refresh and retry.'
          : code === 413
            ? 'Upload too large'
            : code >= 500
              ? 'Service unavailable'
              : e.status && !e.type
                ? e.message
                : 'Invalid request',
    });
  });
  return app;
}
export function localWeb(app) {
  const root = fileURLToPath(new URL('../dist/', import.meta.url));
  app.post('/api/delivery/quote', (req, res) =>
    res.status(503).json({ error: 'delivery_quotes_unavailable' })
  );
  app.use(express.static(root, { extensions: ['html'] }));
  return app;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const demo = process.argv.includes('--demo');
  const db = await database(demo ? 'memory' : 'prod');
  const port = Number(process.env.PORT || 8081);
  if (demo) console.log('LOCAL DEMO ADMIN ONLY', await seed(db, true));
  const app = appFor(
    db,
    demo
      ? {
          sandbox: true,
          env: {},
          secret: randomBytes(32).toString('hex'),
          origin: 'http://127.0.0.1:' + port,
        }
      : {}
  );
  if (demo) localWeb(app);
  app.listen(port, demo ? '127.0.0.1' : '0.0.0.0');
}
