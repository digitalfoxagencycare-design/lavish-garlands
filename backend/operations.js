import { randomUUID } from 'node:crypto';
import { check, text } from './security.js';
import { audit, place, today } from './commerce.js';
const methods = ['cash', 'upi', 'bank_transfer'];
const note = (v) => text(v ?? '', 800, false);
function phone(value) {
  const n = text(value, 20)
    .replace(/[ -]/g, '')
    .replace(/^\+?91(?=\d{10}$)/, '');
  check(/^[6-9]\d{9}$/.test(n), 'Enter a valid Indian phone number');
  return n;
}
function method(v) {
  check(methods.includes(v), 'Select cash, UPI or bank transfer');
  return v;
}
function decimal(value, scale = 100) {
  check(
    typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= 10000000 &&
      Math.abs(Math.round(value * scale) - value * scale) < 0.000001,
    'Invalid quantity or amount'
  );
  return Math.round(value * scale);
}
async function lookup(r, k, id) {
  check(typeof id === 'string' && /^[0-9a-f]{24}$/.test(id));
  const row = await r.one(k, { _id: id });
  check(row, 'Record not found', 404);
  return row;
}
export function operations(route, clock, gateway) {
  route('post', '/admin/orders', 'admin', async (r, u, b) => {
    check(['whatsapp', 'walkin'].includes(b.source), 'Select a manual source');
    const number = phone(b.customerPhone ?? b.phone),
      name = text(b.customerName ?? b.name);
    const status = b.paymentStatus ?? 'pending';
    check(['pending', 'paid'].includes(status), 'Invalid payment status');
    const account = await r.one('User', { phone: number });
    if (account) check(account.role === 'customer' && account.isActive, 'Account unavailable', 409);
    // A contact must not reserve the phone number for storefront authentication.
    let customer = account ?? (await r.one('Customer', { phone: number }));
    if (!account && customer?.name !== name)
      customer = await r.save('Customer', { ...customer, phone: number, name });
    const onlinePayment = b.paymentMethod === 'razorpay';
    if (onlinePayment)
      check(
        status === 'pending' && account && gateway !== 'disabled',
        'Use a registered customer and a pending payment for Razorpay',
        409
      );
    const data = {
      source: b.source,
      customerName: name,
      items: b.items,
      deliveryDate: b.deliveryDate,
      deliverySlot: b.deliverySlot,
      deliveryAddress: b.deliveryAddress,
      customNotes: b.customNotes,
      paymentMode: onlinePayment ? 'RAZORPAY' : 'COD',
      paymentMethod: onlinePayment ? 'razorpay' : method(b.paymentMethod ?? 'cash'),
      paymentStatus: status,
      requestKey: b.requestKey ?? randomUUID(),
      saveAddress: !account,
    };
    return place(r, { ...customer, name }, data, clock(), gateway, u);
  });
  route('patch', '/admin/orders/:id/payment', 'admin', async (r, u, b, id) => {
    const row = await lookup(r, 'Order', id);
    check(
      row.paymentMode === 'COD' &&
        !row.refundState &&
        row.paymentStatus !== 'refunded' &&
        row.orderStatus !== 'cancelled' &&
        !row.dispatchPending,
      'Cannot change this payment',
      409
    );
    const paymentMethod = method(b.paymentMethod ?? row.paymentMethod);
    const paymentStatus = b.paymentStatus ?? row.paymentStatus;
    check(
      paymentStatus === 'paid' || paymentStatus === row.paymentStatus,
      'Payment cannot be reversed here',
      409
    );
    check(
      !(
        row.courierMode === 'live' &&
        row.orderStatus === 'out_for_delivery' &&
        row.paymentStatus === 'pending' &&
        paymentStatus === 'paid'
      ),
      'Courier is already collecting COD',
      409
    );
    if (row.paymentMethod === paymentMethod && row.paymentStatus === paymentStatus) return row;
    await audit(r, u, 'order.payment', row.orderNumber, { paymentMethod, paymentStatus });
    return r.save('Order', { ...row, paymentMethod, paymentStatus });
  });
  route('get', '/admin/inventory', 'admin', async (r, u, b, id, q) => {
    const items = await r.find('FlowerInventoryItem');
    const logs = (await r.find('StockMovement')).reverse();
    return items
      .map((i) => ({
        ...i,
        isLowStock: i.currentQty <= i.minQty,
        movements: logs.filter((x) => x.itemId === i._id).slice(0, 30),
      }))
      .filter((i) => q.low !== 'true' || i.isLowStock);
  });
  async function inventory(r, u, b, id) {
    const old = id ? await lookup(r, 'FlowerInventoryItem', id) : null;
    const unit = old?.unit ?? b.unit;
    check(['kg', 'pcs', 'bunches'].includes(unit), 'Check unit');
    const scale = unit === 'kg' ? 1000 : 1;
    const type = b.type ?? 'in';
    check(['in', 'used', 'wastage'].includes(type) && (old || type === 'in'), 'Invalid movement');
    const qty = decimal(b.qty ?? (old ? undefined : (b.currentQty ?? 0)), scale);
    check(!old || qty > 0, 'Enter a positive movement');
    const available = decimal(old?.currentQty ?? 0, scale) + (type === 'in' ? qty : -qty);
    check(available >= 0 && available <= 10000000 * scale, 'Insufficient or invalid stock', 409);
    const row = await r.save('FlowerInventoryItem', {
      ...old,
      name: old?.name ?? text(b.name),
      unit,
      minQty: decimal(b.minQty ?? old?.minQty ?? 0, scale) / scale,
      currentQty: available / scale,
      lastUpdated: clock(),
    });
    if (qty)
      await r.save('StockMovement', {
        actor: u._id,
        itemId: row._id,
        type,
        qty: qty / scale,
        afterQty: row.currentQty,
        notes: note(b.notes),
      });
    await audit(r, u, 'inventory.' + type, row._id, { qty: qty / scale });
    return row;
  }
  route('post', '/admin/inventory', 'admin', (r, u, b) => inventory(r, u, b, b.itemId));
  route('patch', '/admin/inventory/:id', 'admin', inventory);
  route('patch', '/admin/inventory', 'admin', (r, u, b) =>
    inventory(r, u, b, text(b.itemId ?? b.id))
  );
  route('get', '/admin/vendors', 'admin', async (r) => {
    const purchases = await r.find('VendorPurchase');
    return (await r.find('Vendor')).map((v) => ({
      ...v,
      balanceDue:
        purchases
          .filter((p) => p.vendorId === v._id)
          .reduce((n, p) => n + decimal(p.balanceDue), 0) / 100,
    }));
  });
  async function vendor(r, u, b, id) {
    const old = id ? await lookup(r, 'Vendor', id) : null,
      v = { active: true, ...old, ...b };
    check(typeof v.active === 'boolean');
    const row = await r.save('Vendor', {
      ...old,
      name: text(v.name),
      phone: phone(v.phone),
      category: text(v.category),
      notes: note(v.notes),
      active: v.active,
    });
    await audit(r, u, old ? 'vendor.edit' : 'vendor.add', row._id);
    return row;
  }
  route('post', '/admin/vendors', 'admin', vendor);
  route('patch', '/admin/vendors/:id', 'admin', vendor);
  route('patch', '/admin/vendors', 'admin', (r, u, b) => vendor(r, u, b, text(b.id ?? b.vendorId)));
  route('get', '/admin/vendors/:id/purchases', 'admin', (r, u, b, id) =>
    r.find('VendorPurchase', { vendorId: id })
  );
  route('post', '/admin/vendors/:id/purchases', 'admin', async (r, u, b, id) => {
    check((await lookup(r, 'Vendor', id)).active, 'Inactive vendor', 409);
    const date = text(b.date, 10),
      time = Date.parse(date + 'T00:00:00+05:30');
    check(
      Number.isFinite(time) && today(new Date(time)) === date && date <= today(clock()),
      'Invalid purchase date'
    );
    const total = decimal(b.totalAmount),
      paid = decimal(b.paidAmount ?? 0);
    check(total > 0 && paid <= total, 'Check purchase amounts');
    const mode = method(b.paymentMode ?? 'cash');
    const row = await r.save('VendorPurchase', {
      vendorId: id,
      date,
      itemsSummary: text(b.itemsSummary, 500),
      totalAmount: total / 100,
      paidAmount: paid / 100,
      balanceDue: (total - paid) / 100,
      paymentMode: mode,
      notes: note(b.notes),
      payments: paid ? [{ actor: u._id, amount: paid / 100, mode, at: clock() }] : [],
    });
    await audit(r, u, 'purchase.add', row._id, { total, paid });
    return row;
  });
  route('patch', '/admin/vendor-purchases/:id/pay', 'admin', async (r, u, b, id) => {
    const row = await lookup(r, 'VendorPurchase', id),
      amount = decimal(b.amount ?? b.paidAmount),
      mode = method(b.paymentMode ?? row.paymentMode),
      key = text(b.requestKey ?? randomUUID(), 80);
    const previous = row.payments.find((x) => x.key === key);
    if (previous) {
      check(previous.amount === amount / 100 && previous.mode === mode, 'Payment key reused', 409);
      return row;
    }
    check(
      amount > 0 && amount <= decimal(row.balanceDue),
      'Payment exceeds outstanding balance',
      409
    );
    row.paidAmount = (decimal(row.paidAmount) + amount) / 100;
    row.balanceDue = (decimal(row.totalAmount) - decimal(row.paidAmount)) / 100;
    row.payments.push({ actor: u._id, amount: amount / 100, mode, key, at: clock() });
    await audit(r, u, 'purchase.payment', id, { amount: amount / 100, mode });
    return r.save('VendorPurchase', row);
  });
  route('get', '/admin/analytics', 'admin', async (r) => {
    const date = today(clock()),
      orders = await r.find('Order'),
      sales = orders.filter(
        (o) =>
          today(new Date(o.createdAt)) === date &&
          o.orderStatus !== 'cancelled' &&
          o.paymentStatus !== 'refunded'
      );
    function report(field, keys) {
      return keys.map((name) => {
        const rows = sales.filter((o) => o[field] === name);
        return {
          name,
          count: rows.length,
          revenue: rows.reduce((s, o) => s + (o.paymentStatus === 'paid' ? o.total : 0), 0),
        };
      });
    }
    const products = new Map();
    for (const o of sales.filter((o) => o.paymentStatus === 'paid'))
      for (const i of o.items) {
        const p = products.get(i.productId) ?? { name: i.name, qty: 0, revenue: 0 };
        p.qty += i.qty;
        p.revenue += i.qty * i.price;
        products.set(i.productId, p);
      }
    const slots = {};
    for (const o of orders)
      if (o.deliveryDate === date && !['cancelled', 'delivered'].includes(o.orderStatus))
        slots[o.deliverySlot] = (slots[o.deliverySlot] ?? 0) + 1;
    const lowStock = (await r.find('Product'))
      .filter((p) => p.isActive && p.trackStock && p.stockQty <= p.lowStockThreshold)
      .map((p) => ({ name: p.name, qty: p.stockQty, unit: 'pcs' }));
    for (const i of await r.find('FlowerInventoryItem'))
      if (i.currentQty <= i.minQty)
        lowStock.push({ name: i.name, qty: i.currentQty, unit: i.unit });
    const due =
      (await r.find('VendorPurchase')).reduce((n, p) => n + decimal(p.balanceDue), 0) / 100;
    return {
      date,
      sources: report('source', ['online', 'whatsapp', 'walkin']),
      methods: report('paymentMethod', ['razorpay', ...methods]),
      top: [...products.values()]
        .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
        .slice(0, 5),
      slots,
      lowStock,
      due,
    };
  });
}
