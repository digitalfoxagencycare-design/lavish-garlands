import { createHash, randomUUID } from 'node:crypto';
import { check, num, text } from './security.js';
import { slots, steps } from './models.js';
export const today = (d = new Date()) => new Date(+d + 19800000).toISOString().slice(0, 10);
export const settings = (r) => r.one('StoreSettings', { key: 'store' });
// Minutes since IST midnight for a Date.
export const istMinutes = (d = new Date()) => {
  const t = new Date(+d + 19800000);
  return t.getUTCHours() * 60 + t.getUTCMinutes();
};
const clockTime = /^([01]\d|2[0-3]):[0-5]\d$/;
// Zone fee for a PIN, falling back to the flat store fee.
export function zoneFor(store, pincode) {
  const zone = (store.zones ?? []).find((z) => z.pincodes.includes(pincode));
  return zone ? { zone: zone.name, fee: zone.fee } : { zone: null, fee: store.deliveryFee };
}
export function deliveryFee(store, pincode, subtotal) {
  return subtotal >= store.freeDeliveryThreshold ? 0 : zoneFor(store, pincode).fee;
}
// Customer-facing booking rules beyond PIN, slot and lead time.
export function bookable(store, date, now) {
  check(!(store.blockedDates ?? []).includes(date), 'We are not delivering on ' + date);
  const cutoff = store.sameDayCutoff;
  if (cutoff && date === today(now)) {
    const [h, m] = cutoff.split(':').map(Number);
    check(
      istMinutes(now) < h * 60 + m,
      'Same-day orders close at ' + cutoff + ' IST. Choose a later date.'
    );
  }
}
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
  check(Array.isArray(v.zones ?? []) && (v.zones ?? []).length <= 20, 'Up to 20 zones');
  const seen = new Set();
  const zones = (v.zones ?? []).map((z) => {
    check(z && typeof z === 'object', 'Check delivery zones');
    const zonePins = list(z.pincodes, 500);
    check(
      zonePins.length && zonePins.every((x) => pincodes.includes(x) && !seen.has(x)),
      'Each zone PIN must be serviceable and belong to one zone'
    );
    zonePins.forEach((x) => seen.add(x));
    return { name: text(z.name, 60), fee: num(z.fee, 100000), pincodes: zonePins };
  });
  const sameDayCutoff = text(v.sameDayCutoff ?? '', 5, false);
  check(!sameDayCutoff || clockTime.test(sameDayCutoff), 'Use HH:MM for the same-day cutoff');
  const blockedDates = list(v.blockedDates ?? [], 120);
  check(
    blockedDates.every(
      (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && today(new Date(d + 'T00:00:00+05:30')) === d
    ),
    'Use YYYY-MM-DD for blocked dates'
  );
  check(typeof (v.advancePaymentEnabled ?? false) === 'boolean', 'Check advance payment setting');
  const advancePercent = num(v.advancePercent ?? 50, 90, 10);
  return {
    ...old,
    zones,
    sameDayCutoff,
    advancePaymentEnabled: v.advancePaymentEnabled ?? false,
    advancePercent,
    advanceMinOrder: num(v.advanceMinOrder ?? 0),
    blockedDates: blockedDates.sort(),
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
  const variants = productVariants(v.variants ?? []);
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
    variants,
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
// Optional product options. Each has a unique SKU and an explicit price; inactive ones stay listed.
export function productVariants(rows) {
  check(Array.isArray(rows) && rows.length <= 12, 'Up to 12 variants');
  const seen = new Set();
  return rows.map((x) => {
    check(x && typeof x === 'object', 'Check variants');
    const sku = text(x.sku, 40).toUpperCase();
    check(/^[A-Z0-9-]{1,40}$/.test(sku) && !seen.has(sku), 'Each variant needs a unique SKU');
    seen.add(sku);
    check(
      x.isActive === undefined || typeof x.isActive === 'boolean',
      'Check variant availability'
    );
    return {
      sku,
      label: text(x.label, 40),
      price: num(x.price, 1000000, 1),
      isActive: x.isActive ?? true,
    };
  });
}
// Server-side price for one order line. A product with variants must be ordered by SKU.
export function linePrice(p, sku) {
  const variants = p.variants ?? [];
  if (!variants.length) {
    check(sku == null || sku === '', 'Catalog changed. Review your bag.', 409);
    return { price: p.price };
  }
  const v = variants.find((x) => x.sku === sku && x.isActive);
  check(v, 'Choose an available option for ' + p.name, 409);
  return { price: v.price, variantSku: v.sku, variantLabel: v.label };
}
// Advance amount for an order total, or null when advance payment does not apply.
export function advanceTerms(store, total) {
  if (!store?.advancePaymentEnabled || total < (store.advanceMinOrder ?? 0)) return null;
  const percent = store.advancePercent ?? 50;
  const advanceAmount = Math.ceil((total * percent) / 100);
  if (advanceAmount < 1 || advanceAmount >= total) return null;
  return { percent, advanceAmount, balanceDue: total - advanceAmount };
}
// Money actually received for an order, for revenue figures.
export function collected(o) {
  if (o.orderStatus === 'cancelled') return 0;
  if (o.paymentStatus === 'paid') return o.total;
  if (o.paymentStatus === 'advance_paid') return o.advanceAmount ?? 0;
  return 0;
}
export const settled = (o) => o.paymentStatus === 'paid' || o.paymentStatus === 'advance_paid';
// Record the remaining balance of an advance order as collected offline.
export function collectBalance(o, method, at) {
  check(['cash', 'upi', 'bank_transfer'].includes(method), 'Select cash, UPI or bank transfer');
  check(o.paymentStatus === 'advance_paid' && o.balanceDue > 0, 'No balance due', 409);
  o.balanceCollected = o.balanceDue;
  o.balanceDue = 0;
  o.balanceMethod = method;
  o.balanceCollectedAt = at;
  o.paymentStatus = 'paid';
  return o;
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
  if (!admin) bookable(store, deliveryDate, now);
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
    check(p, 'Catalog changed. Review your bag.', 409);
    const unit = linePrice(p, item.variantSku);
    check(
      (admin && item.price == null) || unit.price === item.price,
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
    subtotal += unit.price * qty;
    items.push({
      productId: p._id,
      stockDeducted: p.trackStock,
      price: unit.price,
      variantSku: unit.variantSku,
      variantLabel: unit.variantLabel,
      name: p.name,
      qty,
      customNote: text(item.customNote ?? '', 300, false),
    });
  }
  const fee =
    admin && b.source === 'walkin' ? 0 : deliveryFee(store, deliveryAddress.pincode, subtotal);
  const plan = b.paymentPlan ?? 'full';
  check(['full', 'advance'].includes(plan), 'Invalid payment plan');
  let terms = null;
  if (plan === 'advance') {
    check(b.paymentMode === 'RAZORPAY' && !admin, 'Advance payment is paid online', 400);
    // Amounts come from server prices only; any client-sent amount is ignored.
    terms = advanceTerms(store, subtotal + fee);
    check(terms, 'Advance payment is not available for this order', 409);
  }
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
    deliveryFee: fee,
    discount: 0,
    total: subtotal + fee,
    paymentMode: b.paymentMode,
    ...(b.paymentMode === 'RAZORPAY' ? { paymentPlan: plan } : {}),
    ...(terms ? { advanceAmount: terms.advanceAmount, balanceDue: terms.balanceDue } : {}),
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
      (settled(order) && b.orderStatus !== 'cancelled') ||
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
    check(!settled(order), 'Refund the order first', 409);
    await restoreStock(r, order);
  }
  if (status === 'delivered' && order.paymentStatus === 'advance_paid') {
    check(b.cashCollected === true, 'Confirm the balance was collected');
    collectBalance(order, b.balanceMethod ?? 'cash', new Date());
  }
  if (status === 'delivered' && order.paymentMode === 'COD' && order.paymentStatus !== 'paid') {
    check(b.cashCollected === true, 'Confirm cash collection');
    order.paymentStatus = 'paid';
  }
  order.statusHistory.push({ actor: u._id, status, at: new Date() });
  if (status === 'out_for_delivery') {
    order.courierPartner = 'self_delivery';
    order.courierTrackingId = text(b.courierTrackingId ?? '', 90, false);
    Object.assign(order, rider(b));
  }
  const updated = await r.save('Order', { ...order, orderStatus: status }, { orderStatus: old });
  await audit(r, u, 'order.status', order.orderNumber, { old, status });
  return updated;
}
// Driver details for in-house delivery. Missing fields keep their current values.
export function rider(b) {
  const out = {};
  if (b.riderName != null) out.riderName = text(b.riderName, 80, false) || undefined;
  if (b.riderPhone != null) {
    const p = text(b.riderPhone, 20, false)
      .replace(/[ -]/g, '')
      .replace(/^\+?91(?=\d{10}$)/, '');
    check(!p || /^[6-9]\d{9}$/.test(p), 'Enter a valid rider phone number');
    out.riderPhone = p || undefined;
  }
  if (b.deliveryNotes != null) out.deliveryNotes = text(b.deliveryNotes, 300, false) || undefined;
  return out;
}
// Customer-safe tracking view: no internal IDs, actors, full address or payment references.
export function publicOrder(o) {
  const live = o.orderStatus === 'out_for_delivery';
  return {
    orderNumber: o.orderNumber,
    orderStatus: o.orderStatus,
    statusHistory: o.statusHistory.map(({ status, at }) => ({ status, at })),
    deliveryDate: o.deliveryDate,
    deliverySlot: o.deliverySlot,
    area: o.deliveryAddress.area,
    pincode: o.deliveryAddress.pincode,
    items: o.items.map(({ name, qty, variantLabel }) => ({ name, qty, variantLabel })),
    paymentPlan: o.paymentPlan,
    advanceAmount: o.advanceAmount,
    balanceDue: o.balanceDue,
    total: o.total,
    paymentMode: o.paymentMode,
    paymentStatus: o.paymentStatus,
    paymentRetry:
      o.paymentMode === 'RAZORPAY' && o.paymentStatus === 'pending' && !!o.failedPaymentId,
    courierPartner: o.courierPartner,
    courierStatus: o.courierStatus,
    courierTrackingUrl: o.courierTrackingUrl,
    courierHistory: (o.courierHistory ?? []).map(({ status, at }) => ({ status, at })),
    riderName: live ? o.riderName : undefined,
    riderPhone: live ? o.riderPhone : undefined,
    updatedAt: o.updatedAt,
  };
}

export function metrics(rows, now, products = []) {
  const date = today(now);
  const daily = rows.filter((o) => today(new Date(o.createdAt)) === date);
  const count = (...states) => rows.filter((o) => states.includes(o.orderStatus)).length;
  const open = rows.filter((o) => !['delivered', 'cancelled'].includes(o.orderStatus));
  return {
    todayOrders: daily.length,
    todayRevenue: daily.reduce((a, b) => a + collected(b), 0),
    pendingCrafting: count('placed', 'confirmed', 'crafting'),
    outForDelivery: count('out_for_delivery'),
    delivered: count('delivered'),
    totalRevenue: rows.reduce((a, b) => a + collected(b), 0),
    balanceOutstanding: rows
      .filter((o) => o.paymentStatus === 'advance_paid' && o.orderStatus !== 'cancelled')
      .reduce((a, b) => a + (b.balanceDue ?? 0), 0),
    todayDeliveries: open.filter((o) => o.deliveryDate === date).length,
    upcomingDeliveries: open.filter((o) => o.deliveryDate > date).length,
    lowStockProducts: products.filter(
      (p) => p.isActive && p.trackStock && p.stockQty <= p.lowStockThreshold
    ).length,
    disabledProducts: products.filter((p) => !p.isActive).length,
  };
}
