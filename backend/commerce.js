import { createHash, randomUUID } from 'node:crypto';
import { check, num, text } from './security.js';
import { slots, steps } from './models.js';
export const today = (d = new Date()) => new Date(+d + 19800000).toISOString().slice(0, 10);
export const settings = (r) => r.one('StoreSettings', { key: 'store' });
export function list(a, max = 80) {
  check(Array.isArray(a) && a.length <= max);
  return [...new Set(a.map((v) => text(v, 90)))];
}
export function configure(old, b) {
  const v = { ...old, ...b };
  const deliverySlots = list(v.deliverySlots, 4),
    categories = list(v.categories),
    pincodes = list(v.pincodes, 500);
  check(
    deliverySlots.length &&
      deliverySlots.every((x) => slots.includes(x)) &&
      categories.length &&
      pincodes.length &&
      pincodes.every((x) => /^50\d{4}$/.test(x)) &&
      /^91[6-9]\d{9}$/.test(v.whatsapp),
    'Check slots, categories, support number and Hyderabad PIN codes'
  );
  return {
    ...old,
    categories,
    pincodes,
    deliverySlots,
    whatsapp: text(v.whatsapp, 12),
    pickupAddress: text(v.pickupAddress, 300),
    deliveryFee: num(v.deliveryFee),
    freeDeliveryThreshold: num(v.freeDeliveryThreshold),
  };
}
export async function product(r, b, old = {}) {
  const v = { isFeatured: false, isActive: true, tags: [], leadTimeHours: 12, ...old, ...b };
  check(typeof (v.trackStock ?? true) === 'boolean');
  if (old._id && b.expectedStock !== undefined)
    check(old.stockQty === b.expectedStock, 'Stock changed. Refresh products.', 409);
  const name = text(v.name),
    category = text(v.category),
    slug = text(v.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
  const price = num(v.price, 1000000, 1),
    images = list(v.images, 6);
  check(
    (await settings(r)).categories.includes(category) &&
      /^[a-z0-9-]+$/.test(slug) &&
      images.length &&
      typeof v.isActive === 'boolean' &&
      typeof v.isFeatured === 'boolean',
    'Check category, slug and images'
  );
  for (const url of images) {
    if (/^\/images\/[a-f0-9]+\.(webp|jpeg)$/.test(url)) continue;
    check(
      /^\/api\/v1\/photos\/[a-f0-9]{24}$/.test(url) &&
        (await r.one('Photo', { _id: url.split('/').pop() })),
      'Invalid image'
    );
  }
  return {
    ...old,
    stockQty: num(v.stockQty ?? 50),
    lowStockThreshold: num(v.lowStockThreshold ?? 5),
    trackStock: v.trackStock ?? true,
    name,
    category,
    slug,
    price,
    mrp: num(v.mrp ?? price, 1000000, price),
    images,
    isActive: v.isActive,
    isFeatured: v.isFeatured,
    tags: list(v.tags, 15),
    leadTimeHours: num(v.leadTimeHours, 720),
    description: text(v.description, 1200),
    freshnessNote: text(v.freshnessNote ?? '', 300, false),
  };
}
export function address(v) {
  check(v && typeof v === 'object');
  const a = {
    label: text(v.label ?? 'Home', 32),
    line1: text(v.line1, 200),
    area: text(v.area, 100),
    city: text(v.city, 80),
    landmark: text(v.landmark ?? '', 120, false),
    pincode: text(v.pincode, 6),
  };
  if (v.lat != null || v.lng != null) {
    check(
      Number.isFinite(v.lat) &&
        Number.isFinite(v.lng) &&
        Math.abs(v.lat) <= 90 &&
        Math.abs(v.lng) <= 180
    );
    a.lat = v.lat;
    a.lng = v.lng;
  }
  return a;
}
export async function restoreStock(r, o) {
  if (o.stockRestored) return;
  for (const item of o.items.filter((i) => i.stockDeducted)) {
    const p = await r.one('Product', { _id: item.productId });
    check(p, 'Missing product', 409);
    await r.save('Product', { ...p, stockQty: p.stockQty + item.qty });
  }
  o.stockRestored = true;
}
export async function place(r, user, b, now, mode = 'disabled', admin = null) {
  const requestKey = text(b.requestKey, 80);
  check(/^[a-f0-9-]{36}$/i.test(requestKey), 'Missing checkout key');
  const fingerprint = createHash('sha256').update(JSON.stringify(b)).digest('hex');
  const existing = await r.one('Order', { customerId: user._id, requestKey });
  if (existing) {
    check(existing.fingerprint === fingerprint, 'Checkout key already used', 409);
    return existing;
  }
  check(
    b.paymentMode !== 'RAZORPAY' || mode !== 'disabled',
    'Online payments are not enabled. Choose COD.',
    409
  );
  check(
    ['COD', 'RAZORPAY'].includes(b.paymentMode) &&
      Array.isArray(b.items) &&
      b.items.length &&
      b.items.length <= 30
  );
  const deliveryAddress = address(b.deliveryAddress),
    deliveryDate = text(b.deliveryDate, 10),
    deliverySlot = text(b.deliverySlot);
  const store = await settings(r);
  check(
    admin || store.pincodes.includes(deliveryAddress.pincode),
    'Delivery is unavailable at this PIN'
  );
  check(store.deliverySlots.includes(deliverySlot), 'Select an available slot');
  const start = Date.parse(
    deliveryDate + 'T' + ['06', '09', '13', '17'][slots.indexOf(deliverySlot)] + ':00:00+05:30'
  );
  check(
    Number.isFinite(start) &&
      today(new Date(start)) === deliveryDate &&
      (admin ? deliveryDate >= today(now) : start > +now),
    'Check delivery date and slot'
  );
  let subtotal = 0;
  const items = [];
  for (const item of b.items) {
    check(typeof item?.productId === 'string' && /^[a-f0-9]{24}$/.test(item.productId));
    const p = await r.one('Product', { _id: item.productId, isActive: true });
    check(
      p && ((admin && item.price == null) || p.price === item.price),
      'Catalog changed. Review your bag.',
      409
    );
    check(
      admin || start >= +now + p.leadTimeHours * 3600000,
      p.name + ' needs ' + p.leadTimeHours + ' hours of notice'
    );
    const qty = num(item.qty, 99, 1);
    if (p.trackStock) {
      check(p.stockQty >= qty, p.name + ' · only ' + p.stockQty + ' available', 409);
      await r.save('Product', { ...p, stockQty: p.stockQty - qty });
    }
    subtotal += p.price * qty;
    items.push({
      productId: p._id,
      stockDeducted: p.trackStock,
      price: p.price,
      name: p.name,
      qty,
      customNote: text(item.customNote ?? '', 300, false),
    });
  }
  const deliveryFee =
    admin && b.source === 'walkin'
      ? 0
      : subtotal >= store.freeDeliveryThreshold
        ? 0
        : store.deliveryFee;
  const order = await r.save('Order', {
    requestKey,
    fingerprint,
    customerModel: admin && !user.role ? 'Customer' : 'User',
    customerId: user._id,
    customerName: user.name,
    customerPhone: user.phone,
    items,
    deliveryDate,
    deliverySlot,
    deliveryAddress,
    subtotal,
    deliveryFee,
    discount: 0,
    total: subtotal + deliveryFee,
    paymentMode: b.paymentMode,
    gatewayMode: b.paymentMode === 'RAZORPAY' ? mode : undefined,
    source: admin ? b.source : 'online',
    paymentMethod: admin ? b.paymentMethod : b.paymentMode === 'COD' ? 'cash' : 'razorpay',
    customNotes: text(b.customNotes ?? '', 800, false),
    paymentStatus: admin ? b.paymentStatus : 'pending',
    orderNumber: 'LG-' + randomUUID().replaceAll('-', '').slice(0, 14).toUpperCase(),
    orderStatus: 'placed',
    statusHistory: [{ status: 'placed', actor: admin?._id ?? user._id, at: now }],
  });
  if (
    b.saveAddress === true &&
    !user.addresses.some(
      (a) => a.line1 === deliveryAddress.line1 && a.pincode === deliveryAddress.pincode
    )
  )
    await r.save(order.customerModel, {
      ...user,
      addresses: [deliveryAddress, ...user.addresses].slice(0, 10),
    });
  await audit(r, admin || user, 'order.placed', order.orderNumber, { total: order.total });
  return order;
}
export const audit = (r, u, action, subject, detail) =>
  r.save('Audit', { actorId: u?._id, action, subject, detail });
export async function advance(r, u, order, b) {
  check(
    !order.dispatchPending && !order.paymentPending && !order.refundState,
    'Operation pending or refunded',
    409
  );
  check(
    order.paymentMode === 'COD' ||
      (order.paymentStatus === 'paid' && b.orderStatus !== 'cancelled') ||
      (b.orderStatus === 'cancelled' && !order.razorpayOrderId),
    'Check payment or issue a refund first',
    409
  );
  check(!order.courierMode || order.courierMode === 'self', 'Use courier tracking', 409);
  if (order.courierMode === 'self' && b.orderStatus === 'delivered') {
    order.courierStatus = 'delivered';
    order.courierHistory.push({ status: 'delivered', at: new Date() });
  }
  const old = order.orderStatus,
    status = b.orderStatus;
  check(
    steps.includes(old) &&
      old !== 'delivered' &&
      (steps[steps.indexOf(old) + 1] === status ||
        (status === 'cancelled' && old !== 'out_for_delivery')),
    'Invalid order transition',
    409
  );
  if (status === 'cancelled') {
    check(order.paymentStatus !== 'paid', 'Refund the order first', 409);
    await restoreStock(r, order);
  }
  if (status === 'delivered' && order.paymentMode === 'COD' && order.paymentStatus !== 'paid') {
    check(b.cashCollected === true, 'Confirm cash collection');
    order.paymentStatus = 'paid';
  }
  order.statusHistory.push({ actor: u._id, status, at: new Date() });
  if (status === 'out_for_delivery') {
    order.courierPartner = 'self_delivery';
    order.courierTrackingId = text(b.courierTrackingId ?? '', 90, false);
  }
  const updated = await r.save('Order', { ...order, orderStatus: status }, { orderStatus: old });
  await audit(r, u, 'order.status', order.orderNumber, { old, status });
  return updated;
}
export function metrics(rows, now) {
  const daily = rows.filter((o) => today(new Date(o.createdAt)) === today(now));
  const count = (...states) => rows.filter((o) => states.includes(o.orderStatus)).length;
  return {
    todayOrders: daily.length,
    todayRevenue: daily
      .filter((o) => o.paymentStatus === 'paid' && o.orderStatus !== 'cancelled')
      .reduce((a, b) => a + b.total, 0),
    pendingCrafting: count('placed', 'confirmed', 'crafting'),
    outForDelivery: count('out_for_delivery'),
    delivered: count('delivered'),
  };
}
