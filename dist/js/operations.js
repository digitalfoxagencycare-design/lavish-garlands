import {
  api,
  esc,
  money,
  input,
  button,
  formData,
  formatAddress,
  title,
  lines,
} from './client.js?v=20261218';
const names = {
  online: 'Online',
  whatsapp: 'WhatsApp',
  walkin: 'Walk-in',
  upi: 'UPI',
  cash: 'Cash',
  razorpay: 'Razorpay',
  bank_transfer: 'Bank transfer',
};
export const label = (v) => names[v] || title(v);
const get = (p) => api('admin/' + p);
const localDay = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const count = (k, name, value = '', step = 1, min = 0) =>
  input(k, name, value, 'required type="number" min="' + min + '" step="' + step + '"');
const choose = (k, name, values, v) =>
  '<label>' +
  name +
  '<select name="' +
  k +
  '">' +
  values
    .map(
      (x) =>
        '<option value="' +
        esc(x) +
        '" ' +
        (v === x ? 'selected' : '') +
        '>' +
        esc(names[x] || x) +
        '</option>'
    )
    .join('') +
  '</select></label>';
const methods = (key = 'paymentMode', v) =>
  choose(key, 'Payment method', ['cash', 'upi', 'bank_transfer'], v);
const notes = (v = '') => input('notes', 'Notes', v, 'maxlength="800"');
const row = (a, b) =>
  '<div class="ops-pair"><span>' + esc(a) + '</span><b>' + esc(b) + '</b></div>';
const group = (heading, body) =>
  '<section class="lg-box lg-card-gold"><h3>' + heading + '</h3>' + body + '</section>';
export const newOrder = () => button('+ New WhatsApp Order', 'manual', 'ops-gold');
export const stockNav = () =>
  '<div class="lg-toolbar ops-subnav">' +
  ['Products', 'Inventory', 'Vendors'].map((n) => button(n, n)).join('') +
  '</div>';
export function stockBadge(p) {
  const low = p.stockQty <= p.lowStockThreshold;
  return (
    '<span class="lg-pill lg-' +
    (!p.trackStock ? 'info' : !p.stockQty ? 'bad' : low ? 'warn' : 'ok') +
    '">' +
    (!p.trackStock
      ? 'Untracked'
      : (!p.stockQty ? 'Out of Stock' : low ? 'Low Stock' : 'In Stock') + ' · ' + p.stockQty) +
    '</span>'
  );
}
export function stockFields(v) {
  return (
    count('stockQty', 'Available units', v.stockQty ?? 50) +
    count('lowStockThreshold', 'Low stock at', v.lowStockThreshold ?? 5) +
    '<label><input type="checkbox" name="trackStock" ' +
    (v.trackStock === false ? '' : 'checked') +
    '> Track stock</label>'
  );
}
export function analytics(a) {
  const summary = (items) =>
    items.map((i) => row(label(i.name) + ' · ' + i.count, money(i.revenue))).join('');
  return (
    '<h3 class="ops-section">Sales today · ' +
    esc(a.date) +
    ' IST</h3><div class="ops-insights">' +
    group('Order sources', summary(a.sources)) +
    group('Payment methods', summary(a.methods)) +
    group(
      'Top selling garlands',
      a.top.map((i) => row(i.name + ' × ' + i.qty, money(i.revenue))).join('') ||
        '<p>No paid orders today.</p>'
    ) +
    group(
      'Today’s pending slots',
      Object.entries(a.slots)
        .map(([k, v]) => row(k, v))
        .join('') || '<p>No deliveries remaining.</p>'
    ) +
    group(
      'Low stock · ' + a.lowStock.length,
      '<div class="ops-low">' +
        (a.lowStock.map((i) => row(i.name, i.qty + ' ' + i.unit)).join('') ||
          'Stock above thresholds') +
        '</div>' +
        button('View inventory', 'Inventory')
    ) +
    group('Vendor balances', '<h2>' + money(a.due) + '</h2>' + button('View vendors', 'Vendors')) +
    '</div>'
  );
}
// Money received so far (advance only, until the balance is collected).
export function collectedAmount(o) {
  if (o.orderStatus === 'cancelled') return 0;
  if (o.paymentStatus === 'paid') return o.total;
  if (o.paymentStatus === 'advance_paid') return o.advanceAmount ?? 0;
  return 0;
}
export function updateMessage(o) {
  return [
    'Lavish Garlands · ' + o.orderNumber,
    'Hello ' + o.customerName + ',',
    ...o.items.map(
      (i) =>
        i.name +
        (i.variantLabel ? ' (' + i.variantLabel + ')' : '') +
        ' × ' +
        i.qty +
        (i.customNote ? ' · ' + i.customNote : '')
    ),
    o.customNotes,
    money(o.total) + ' · ' + title(o.paymentStatus),
    o.paymentStatus === 'advance_paid'
      ? 'Advance paid ' + money(o.advanceAmount) + ' · Balance due ' + money(o.balanceDue)
      : '',
    o.deliveryDate + ' · ' + o.deliverySlot,
    title(o.orderStatus),
    o.courierTrackingId,
    o.courierTrackingUrl,
  ]
    .filter(Boolean)
    .join('\n');
}
// Spreadsheet-safe CSV download. Cells that start like a formula are neutralised.
export function downloadCsv(name, data) {
  const cell = (value) => {
    let s = String(value ?? '');
    if (/^[\s\p{Cc}]*[=+@-]/u.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const csv = '\ufeff' + data.map((items) => items.map(cell).join(',')).join('\r\n');
  const native = window.Capacitor?.Plugins?.OrderDocuments;
  if (native) return native.saveCsv({ csv });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'lavish-' + name + '-' + localDay() + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
// Paid revenue per order date (IST), excluding cancelled and refunded orders.
export function revenueRows(orders) {
  const days = new Map();
  for (const o of orders) {
    const d = new Date(o.createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const v = days.get(d) ?? { orders: 0, paid: 0, revenue: 0, cod: 0, online: 0, balance: 0 };
    v.orders++;
    const got = collectedAmount(o);
    if (got) {
      v.paid++;
      v.revenue += got;
      v.balance += o.paymentStatus === 'advance_paid' ? o.balanceDue : 0;
      // Online is what the gateway took; any balance collected by hand counts as offline.
      const online =
        o.paymentMode === 'COD' ? 0 : o.paymentPlan === 'advance' ? o.advanceAmount : got;
      v.online += online;
      v.cod += got - online;
    }
    days.set(d, v);
  }
  return [
    [
      'Date',
      'Orders',
      'Paid orders',
      'Revenue INR',
      'COD / offline INR',
      'Online INR',
      'Balance outstanding INR',
    ],
    ...[...days]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([d, v]) => [d, v.orders, v.paid, v.revenue, v.cod, v.online, v.balance]),
  ];
}
function exportCsv(orders) {
  const data = [
    [
      'Order',
      'Source',
      'Customer',
      'Phone',
      'Delivery date',
      'Slot',
      'Address',
      'Items',
      'Total INR',
      'Method',
      'Payment',
      'Status',
      'Notes',
      'Delivery fee INR',
      'Rider',
      'Advance paid INR',
      'Balance due INR',
    ],
    ...orders.map((o) => [
      o.orderNumber,
      label(o.source),
      o.customerName,
      o.customerPhone,
      o.deliveryDate,
      o.deliverySlot,
      [
        o.deliveryAddress.line1,
        o.deliveryAddress.area,
        o.deliveryAddress.city,
        o.deliveryAddress.pincode,
      ].join(', '),
      o.items
        .map((i) => i.name + (i.variantLabel ? ' (' + i.variantLabel + ')' : '') + ' × ' + i.qty)
        .join(', '),
      o.total,
      label(o.paymentMethod),
      o.paymentStatus,
      o.orderStatus,
      o.customNotes,
      o.deliveryFee,
      [o.riderName, o.riderPhone].filter(Boolean).join(' · '),
      o.paymentPlan === 'advance' && o.paymentStatus !== 'pending' ? o.advanceAmount : '',
      o.paymentStatus === 'advance_paid' ? o.balanceDue : '',
    ]),
  ];
  return downloadCsv('orders', data);
}
function printSlip(o) {
  document.getElementById('order-slip')?.remove();
  const slip = document.createElement('div');
  slip.id = 'order-slip';
  slip.innerHTML =
    '<h2>Lavish Garlands</h2>' +
    row(o.orderNumber, label(o.source)) +
    row(o.customerName, o.customerPhone) +
    '<p>' +
    formatAddress(o.deliveryAddress) +
    '</p>' +
    row(o.deliveryDate, o.deliverySlot) +
    lines(o) +
    '<p>' +
    esc(o.customNotes) +
    '</p>' +
    row('Delivery', money(o.deliveryFee)) +
    row('Total', money(o.total)) +
    (o.paymentPlan === 'advance'
      ? row('Advance', money(o.advanceAmount)) +
        row('Balance due', money(o.paymentStatus === 'paid' ? 0 : o.balanceDue))
      : '') +
    row(label(o.paymentMethod), title(o.paymentStatus)) +
    row('Status', title(o.orderStatus));
  const native = window.Capacitor?.Plugins?.OrderDocuments;
  if (native) return native.printSlip({ html: slip.innerHTML });
  document.body.append(slip);
  window.print();
  slip.remove();
}
const dialog = document.createElement('dialog');
dialog.id = 'ops-dialog';
dialog.setAttribute('aria-labelledby', 'ops-title');
document.body.append(dialog);
function openForm(heading, content, submit, save, after) {
  dialog.innerHTML =
    '<div class="lg-row"><h2 id="ops-title">' +
    esc(heading) +
    '</h2>' +
    button('Close', 'dismiss') +
    '</div><form class="lg-form-grid">' +
    content +
    '<output role="alert"></output><button class="ops-gold">' +
    submit +
    '</button></form>';
  const f = dialog.querySelector('form'),
    error = f.querySelector('output'),
    send = f.querySelector('.ops-gold');
  const key = crypto.randomUUID();
  dialog.querySelector('[data-do=dismiss]').onclick = () => dialog.close();
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (send.disabled) return;
    send.disabled = true;
    error.textContent = '';
    try {
      await save(formData(f), f, key);
    } catch (err) {
      error.textContent = err.message;
      send.disabled = false;
      return;
    }
    dialog.close();
    await after();
  };
  dialog.showModal();
  return f;
}
const phoneField = (k, v = '') =>
  input(k, 'Phone', v, 'required type="tel" pattern="[6-9][0-9]{9}" maxlength="10"');
async function manual(refresh) {
  const [products, s] = await Promise.all([get('products'), get('settings')]);
  // One choice per sellable option: each active variant, or the product itself.
  const list = products
    .filter((p) => p.isActive && (!p.trackStock || p.stockQty > 0))
    .flatMap((p) =>
      (p.variants || []).length
        ? p.variants
            .filter((v) => v.isActive)
            .map((v) => ({ ...p, price: v.price, sku: v.sku, label: p.name + ' · ' + v.label }))
        : [{ ...p, label: p.name }]
    );
  if (!list.length) throw Error('Add an available product first');
  const f = openForm(
    'New order',
    choose('source', 'Order source', ['whatsapp', 'walkin']) +
      phoneField('customerPhone') +
      '<label class="ops-phone"><input type="checkbox" name="phoneOrder"> Received by phone</label>' +
      input('customerName', 'Customer name') +
      input(
        'deliveryDate',
        'Delivery date',
        localDay(),
        'required type="date" min="' + localDay() + '"'
      ) +
      choose('deliverySlot', 'Delivery slot', s.deliverySlots) +
      input('line1', 'Address or pickup point') +
      input('area', 'Area') +
      input('city', 'City', 'Hyderabad') +
      input('pincode', 'Pincode', '', 'required inputmode="numeric" pattern="[0-9]{6}"') +
      '<fieldset><legend>Garlands</legend><div id="ops-lines"></div>' +
      button('+ Add item', 'addLine') +
      '<div id="ops-total"></div></fieldset>' +
      input('customNotes', 'Ribbon, message or preferences', '', 'maxlength="800"') +
      methods('paymentMethod') +
      choose('paymentStatus', 'Payment', ['pending', 'paid']),
    'Create order',
    async (b, form, key) =>
      api('admin/orders', {
        requestKey: key,
        customerName: b.customerName,
        customerPhone: b.customerPhone,
        source: b.source,
        deliveryDate: b.deliveryDate,
        deliverySlot: b.deliverySlot,
        deliveryAddress: { line1: b.line1, area: b.area, city: b.city, pincode: b.pincode },
        paymentMethod: b.paymentMethod,
        paymentStatus: b.paymentStatus,
        customNotes: (b.phoneOrder ? 'Phone order · ' : '') + b.customNotes,
        items: items(),
      }),
    refresh
  );
  const holder = f.querySelector('#ops-lines');
  function items() {
    return [...holder.children].map((line) => {
      const p = list[line.querySelector('select').selectedIndex];
      return {
        productId: p._id,
        ...(p.sku ? { variantSku: p.sku } : {}),
        price: p.price,
        qty: +line.querySelector('input').value,
      };
    });
  }
  function totals() {
    const subtotal = items().reduce((n, i) => n + i.qty * i.price, 0);
    const fee =
      f.elements.source.value === 'walkin' || subtotal >= s.freeDeliveryThreshold
        ? 0
        : ((s.zones || []).find((z) => z.pincodes.includes(f.elements.pincode.value))?.fee ??
          s.deliveryFee);
    f.querySelector('#ops-total').innerHTML =
      row('Delivery', money(fee)) + row('Total', money(subtotal + fee));
  }
  function add() {
    const line = document.createElement('div');
    line.className = 'ops-line';
    line.innerHTML =
      '<label>Product<select name="productId">' +
      list
        .map(
          (p) =>
            '<option value="' + p._id + '">' + esc(p.label) + ' · ' + money(p.price) + '</option>'
        )
        .join('') +
      '</select></label>' +
      count('qty', 'Qty', 1, 1, 1) +
      button('Remove', 'removeLine');
    line.querySelector('button').onclick = () => {
      if (holder.children.length > 1) line.remove();
      totals();
    };
    holder.append(line);
    totals();
  }
  add();
  f.querySelector('[data-do=addLine]').onclick = add;
  f.oninput = totals;
  const fields = ['customerName', 'line1', 'area', 'city', 'pincode'];
  const auto = new Map();
  f.elements.customerPhone.oninput = () => {
    for (const [k, v] of auto)
      if (f.elements[k].value === v) f.elements[k].value = k === 'city' ? 'Hyderabad' : '';
    auto.clear();
    f.elements.paymentMethod.querySelector('[value="razorpay"]')?.remove();
    f.elements.paymentStatus.disabled = false;
  };
  f.elements.paymentMethod.onchange = () => {
    f.elements.paymentStatus.disabled = f.elements.paymentMethod.value === 'razorpay';
    if (f.elements.paymentStatus.disabled) f.elements.paymentStatus.value = 'pending';
  };
  f.elements.customerPhone.onchange = async (e) => {
    const phone = e.target.value;
    if (!/^[6-9]\d{9}$/.test(phone)) return;
    try {
      const [user] = await get('customers?phone=' + phone);
      if (f.elements.customerPhone.value !== phone) return;
      if (user) {
        if (user.canPayOnline)
          f.elements.paymentMethod.add(new Option('Razorpay · pay via My Orders', 'razorpay'));
        for (const k of fields) {
          const value = k === 'customerName' ? user.name : user.addresses[0]?.[k];
          if (
            value &&
            (!f.elements[k].value || (k === 'city' && f.elements[k].value === 'Hyderabad'))
          ) {
            auto.set(k, value);
            f.elements[k].value = value;
          }
        }
      }
    } catch (err) {
      f.querySelector('output').textContent = err.message;
    }
  };
}

export function operations({ view, run, shell, orders, visible, products, page, openOrders }) {
  let flowers = [],
    vendors = [],
    purchases = [];
  async function inventory() {
    flowers = await get('inventory');
    shell(
      stockNav() +
        '<div class="lg-actions">' +
        button('+ New item', 'flower', 'ops-gold') +
        '</div><div class="ops-insights">' +
        flowers
          .map((i) =>
            group(
              esc(i.name),
              row(i.isLowStock ? 'Low stock' : 'Available', i.currentQty + ' ' + i.unit) +
                row('Alert at', i.minQty) +
                '<div class="lg-actions">' +
                button('+ Add Stock', 'in:' + i._id, 'ops-gold') +
                button('- Log Usage/Wastage', 'usage:' + i._id) +
                '</div><details><summary>Recent movements</summary>' +
                i.movements
                  .map((m) =>
                    row(
                      new Date(m.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) +
                        ' · ' +
                        m.type +
                        ' ' +
                        m.qty +
                        ' ' +
                        m.notes,
                      m.afterQty + ' ' + i.unit
                    )
                  )
                  .join('') +
                '</details>'
            )
          )
          .join('') +
        '</div>',
      'Raw flowers and packing · quantities shown after each movement.'
    );
  }
  async function suppliers() {
    vendors = await get('vendors');
    const total = vendors.reduce((n, v) => n + Math.round(v.balanceDue * 100), 0) / 100;
    shell(
      stockNav() +
        '<div class="lg-toolbar"><b>Total payable · ' +
        money(total) +
        '</b>' +
        button('+ Add Vendor', 'vendor', 'ops-gold') +
        '</div><div class="ops-insights">' +
        vendors
          .map((v) =>
            group(
              esc(v.name),
              row(v.category, v.phone) +
                row(v.active ? 'Balance due' : 'Inactive · due', money(v.balanceDue)) +
                '<p>' +
                esc(v.notes) +
                '</p><div class="lg-actions">' +
                (v.active ? button('+ Log Purchase', 'buy:' + v._id, 'ops-gold') : '') +
                button('Purchases', 'bills:' + v._id) +
                button('Edit', 'vendor:' + v._id) +
                '</div>'
            )
          )
          .join('') +
        '</div>',
      'Suppliers, purchases and outstanding payments.'
    );
  }
  async function bills(id) {
    const v = vendors.find((x) => x._id === id);
    purchases = (await get('vendors/' + id + '/purchases')).reverse();
    shell(
      button('All vendors', 'Vendors') +
        '<h3>' +
        esc(v.name) +
        '</h3>' +
        (v.active ? button('+ Log Purchase', 'buy:' + id, 'ops-gold') : '') +
        '<div class="ops-insights">' +
        (purchases
          .map((p) =>
            group(
              esc(p.itemsSummary),
              row(p.date, money(p.totalAmount)) +
                row('Paid', money(p.paidAmount)) +
                row('Balance due', money(p.balanceDue)) +
                '<p>' +
                esc(p.notes) +
                '</p>' +
                p.payments
                  .map((x) =>
                    row(
                      new Date(x.at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }) +
                        ' · ' +
                        label(x.mode),
                      money(x.amount)
                    )
                  )
                  .join('') +
                (p.balanceDue
                  ? button('Record Payment', 'payVendor:' + p._id, 'ops-gold')
                  : 'Settled')
            )
          )
          .join('') || '<p>No purchases recorded.</p>') +
        '</div>'
    );
  }
  async function action(op, id) {
    const refresh = () => run(() => view(page()));
    const o = orders().find((x) => x._id === id);
    if (op === 'manual') return manual(() => run(openOrders));
    if (op === 'export') return exportCsv(visible());
    if (op === 'export-revenue') return downloadCsv('revenue', revenueRows(orders()));
    if (op === 'print') return printSlip(o);
    if (op === 'payment')
      return openForm(
        'Payment · ' + money(o.total),
        methods('paymentMethod', o.paymentMethod) +
          choose(
            'paymentStatus',
            'Payment status',
            o.paymentStatus === 'paid' ? ['paid'] : ['pending', 'paid'],
            'paid'
          ),
        'Save payment',
        (b) => api('admin/orders/' + id + '/payment', b, 'PATCH'),
        refresh
      );
    if (op === 'stock') {
      const v = products().find((x) => x._id === id);
      return openForm(
        v.name,
        stockFields(v),
        'Save stock',
        (b) =>
          api(
            'admin/products/' + id,
            {
              expectedStock: v.stockQty,
              trackStock: !!b.trackStock,
              lowStockThreshold: +b.lowStockThreshold,
              stockQty: +b.stockQty,
            },
            'PATCH'
          ),
        refresh
      );
    }
    if (op === 'flower')
      return openForm(
        'New inventory item',
        input('name', 'Name') +
          choose('unit', 'Unit', ['kg', 'bunches', 'pcs']) +
          count('currentQty', 'Opening quantity', 0, 0.001) +
          count('minQty', 'Minimum quantity', 0, 0.001),
        'Create item',
        (b) => api('admin/inventory', { ...b, currentQty: +b.currentQty, minQty: +b.minQty }),
        refresh
      );
    if (op === 'in' || op === 'usage') {
      const i = flowers.find((x) => x._id === id),
        step = i.unit === 'kg' ? 0.001 : 1;
      return openForm(
        i.name + ' · ' + i.currentQty + ' ' + i.unit,
        (op === 'usage' ? choose('type', 'Movement', ['used', 'wastage']) : '') +
          count('qty', 'Quantity (' + i.unit + ')', '', step, step) +
          notes(),
        'Save movement',
        (b) =>
          api(
            'admin/inventory/' + id,
            { type: b.type || 'in', qty: +b.qty, notes: b.notes },
            'PATCH'
          ),
        refresh
      );
    }
    if (op === 'vendor') {
      const v = vendors.find((x) => x._id === id) || {};
      return openForm(
        id ? 'Edit vendor' : 'Add vendor',
        input('name', 'Vendor name', v.name) +
          phoneField('phone', v.phone) +
          input('category', 'Category', v.category) +
          notes(v.notes) +
          '<label><input type="checkbox" name="active" ' +
          (v.active === false ? '' : 'checked') +
          '> Active</label>',
        'Save vendor',
        (b) =>
          api(
            'admin/vendors' + (id ? '/' + id : ''),
            { ...b, active: !!b.active },
            id ? 'PATCH' : 'POST'
          ),
        refresh
      );
    }
    if (op === 'bills') return bills(id);
    if (op === 'buy')
      return openForm(
        'Log purchase · ' + vendors.find((v) => v._id === id).name,
        input('date', 'Date', localDay(), 'required type="date" max="' + localDay() + '"') +
          input('itemsSummary', 'Items purchased') +
          count('totalAmount', 'Total (₹)', '', 0.01, 0.01) +
          count('paidAmount', 'Paid (₹)', 0, 0.01) +
          methods() +
          notes(),
        'Save purchase',
        (b) =>
          api('admin/vendors/' + id + '/purchases', {
            ...b,
            totalAmount: +b.totalAmount,
            paidAmount: +b.paidAmount,
          }),
        () => run(() => bills(id))
      );
    if (op === 'payVendor') {
      const p = purchases.find((x) => x._id === id);
      return openForm(
        'Balance · ' + money(p.balanceDue),
        count('amount', 'Pay (₹)', p.balanceDue, 0.01, 0.01) + methods(),
        'Save payment',
        (b, f, key) =>
          api(
            'admin/vendor-purchases/' + id + '/pay',
            { ...b, amount: +b.amount, requestKey: key },
            'PATCH'
          ),
        () => run(() => bills(p.vendorId))
      );
    }
  }
  return { inventory, suppliers, action };
}
