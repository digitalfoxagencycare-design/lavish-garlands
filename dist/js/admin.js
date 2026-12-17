import {
  operations,
  stockFields,
  stockBadge,
  stockNav,
  newOrder,
  analytics,
  label,
  updateMessage,
  downloadCsv,
  collectedAmount,
} from './operations.js?v=20261218';
import {
  api,
  imageUrl,
  mobile,
  el,
  esc,
  money,
  button,
  input,
  options,
  loginForm,
  authenticate,
  formData,
  key,
  stages,
  title,
  lines,
  formatAddress,
  courier,
} from './client.js?v=20261218';
const root = el('#workspace'),
  msg = el('#feedback-admin');
const pages = ['Dashboard', 'Orders', 'Products', 'Inventory', 'Vendors', 'Customers', 'Settings'];
const icons = {
  Inventory: 'M3 7l9-4 9 4-9 4-9-4Zm0 0v10l9 4 9-4V7M12 11v10',
  Vendors: 'M3 10h18L19 4H5L3 10Zm2 0v10h14V10M9 20v-6h6v6',
  Dashboard: 'M4 4h7v7H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 13h7v7H4z',
  Orders: 'M5 7h14l-1 13H6L5 7Zm4 0V6a3 3 0 0 1 6 0v1',
  Products: 'M12 3c2 3 5 4 5 8a5 5 0 0 1-10 0c0-4 3-5 5-8ZM12 16v5M8 21h8',
  Customers:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6 6 0 0 1 3.5 6',
  Settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4v6M9 14v6',
  Plus: 'M12 5v14M5 12h14',
  Edit: 'M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4',
  Off: 'M12 3v9M6.5 6.5a8 8 0 1 0 11 0',
  Open: 'M7 17 17 7M9 7h8v8',
  Chat: 'M4 5h16v11H9l-5 4V5Z',
};
const icon = (name) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' +
  icons[name] +
  '"/></svg>';
const ibtn = (label, action, cls = '', glyph = '') =>
  '<button type="button" class="' +
  cls +
  '" data-do="' +
  esc(action) +
  '">' +
  (glyph ? icon(glyph) : '') +
  esc(label) +
  '</button>';
const digits = (v) => {
  const d = String(v ?? '').replace(/\D/g, '');
  return d.length === 10 ? '91' + d : d;
};
const wa = (phone, text, label = 'WhatsApp') =>
  '<a class="lg-btn lg-wa" target="_blank" rel="noopener noreferrer" href="https://wa.me/' +
  digits(phone) +
  '?text=' +
  encodeURIComponent(text) +
  '">' +
  icon('Chat') +
  esc(label) +
  '</a>';
const IST = { timeZone: 'Asia/Kolkata' };
const day = (d) => new Date(d).toLocaleDateString('en-CA', IST);
const stateClass = {
  placed: 'new',
  confirmed: 'info',
  crafting: 'gold',
  out_for_delivery: 'info',
  delivered: 'ok',
  cancelled: 'bad',
};
const pill = (label, cls = '') => '<span class="lg-pill lg-' + cls + '">' + esc(label) + '</span>';
const statusPill = (s) => pill(title(s), stateClass[s] || 'new');
const payPill = (o) =>
  o.paymentStatus === 'paid'
    ? pill('Paid', 'ok')
    : o.paymentStatus === 'advance_paid'
      ? pill('Advance paid', 'gold')
      : o.paymentStatus === 'refunded'
        ? pill('Refunded', 'bad')
        : o.paymentStatus === 'failed'
          ? pill('Failed', 'bad')
          : o.paymentMode === 'COD'
            ? pill('Pending', 'gold')
            : pill('Pending', 'warn');
const slots = ['Morning 6-9 AM', 'Midday 9 AM-1 PM', 'Afternoon 1-5 PM', 'Evening 5-9 PM'];
const csv = (v = '') =>
  v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
// One zone per line: "Name | fee | PIN, PIN".
function parseZones(v = '') {
  return v
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, fee, pins] = line.split('|').map((s) => s?.trim());
      if (!name || !/^\d+$/.test(fee ?? '') || !pins)
        throw Error('Write each zone as: Name | fee | PIN, PIN');
      return { name, fee: +fee, pincodes: csv(pins) };
    });
}
// One option per line: "Label | price | SKU | off". The server validates and upper-cases SKUs.
function parseVariants(v = '') {
  return v
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [label = '', price = '', sku = '', state = ''] = line
        .split('|')
        .map((x) => x?.trim() ?? '');
      if (
        !label ||
        !/^\d+$/.test(price) ||
        !sku ||
        !['', 'on', 'off'].includes(state.toLowerCase())
      )
        throw Error('Write each option as: Label | price | SKU | off (optional)');
      return { label, price: +price, sku, isActive: state.toLowerCase() !== 'off' };
    });
}
const variantText = (rows = []) =>
  rows
    .map((x) => [x.label, x.price, x.sku, x.isActive ? '' : 'off'].filter(Boolean).join(' | '))
    .join('\n');
const zoneText = (zones = []) =>
  zones.map((z) => z.name + ' | ' + z.fee + ' | ' + z.pincodes.join(', ')).join('\n');
let page,
  config,
  products = [],
  orderRows = [],
  customerRows = [],
  filters = '',
  search = '',
  productQuery = '',
  productCategory = '',
  busy = false;
const get = (path) => api('admin/' + path);
function login() {
  sessionStorage.removeItem(key);
  el('#logout').hidden = true;
  el('#nav').innerHTML = '';
  el('#bar-title').textContent = 'Sign in';
  document.body.classList.remove('lg-authed');
  root.innerHTML =
    '<div class="lg-login"><h1>Florist sign in</h1><p>Manage orders, arrangements and delivery.</p>' +
    loginForm() +
    '</div>';
}
function shell(content, subtitle = '') {
  el('#logout').hidden = false;
  document.body.classList.add('lg-authed');
  el('#bar-title').textContent = page;
  el('#nav').innerHTML = pages
    .map(
      (p) =>
        '<button type="button" data-do="' +
        p +
        '"' +
        (p === page ? ' aria-current="page"' : '') +
        '>' +
        icon(p) +
        '<span>' +
        p +
        '</span></button>'
    )
    .join('');
  root.innerHTML =
    '<div class="lg-head"><h2>' +
    esc(page) +
    '</h2>' +
    (subtitle ? '<p>' + esc(subtitle) + '</p>' : '') +
    '</div>' +
    content;
  scrollTo(0, 0);
}
const modeLabel = {
  live: ['Live', 'ok'],
  test: ['Test mode', 'ok'],
  sandbox: ['Sandbox', 'warn'],
  mock: ['Sandbox', 'warn'],
  disabled: ['Not configured', 'warn'],
};
const connection = (v) => modeLabel[v] || modeLabel.disabled;
async function integrations(compact = false) {
  const states = await get('integrations');
  return (
    '<section class="lg-box lg-card-gold"><h3>Courier &amp; Payment Settings</h3><small>' +
    (compact
      ? 'Razorpay and courier readiness'
      : 'Credential configuration · availability checked at request time') +
    '</small><div class="' +
    (compact ? 'lg-ready' : 'lg-quotes') +
    '">' +
    Object.entries(states)
      .map(([k, v]) => {
        const [label, cls] = connection(v);
        return (
          '<div><b>' +
          esc(title(k)) +
          '</b><br>' +
          (v === 'live' || v === 'test'
            ? 'Connected · ' + (v === 'live' ? 'Live' : 'Test')
            : v === 'sandbox' || v === 'mock'
              ? 'Sandbox Mode'
              : 'Not configured') +
          '<br>' +
          pill(label, cls) +
          '</div>'
        );
      })
      .join('') +
    '</div></section>'
  );
}
// Advance orders: what was paid online, what is still due, and the collection action.
function balanceBlock(o) {
  if (o.paymentPlan !== 'advance') return '';
  const due = o.paymentStatus === 'paid' || o.paymentStatus === 'refunded' ? 0 : o.balanceDue;
  return (
    '<p class="lg-balance">' +
    (o.paymentStatus === 'pending' ? 'Advance due online · ' : 'Advance paid · ') +
    money(o.advanceAmount) +
    ' · Balance due · <b>' +
    money(due) +
    '</b>' +
    (o.balanceCollected
      ? ' · Balance collected · ' + money(o.balanceCollected) + ' (' + label(o.balanceMethod) + ')'
      : '') +
    '</p>' +
    (o.paymentStatus === 'advance_paid' &&
    o.orderStatus !== 'cancelled' &&
    !o.refundState &&
    !o.dispatchPending
      ? '<form class="lg-actions" data-balance="' +
        esc(o._id) +
        '"><label>Collected by<select name="method">' +
        ['cash', 'upi', 'bank_transfer']
          .map((m) => '<option value="' + m + '">' + esc(label(m)) + '</option>')
          .join('') +
        '</select></label><button class="ops-gold">Mark Balance Collected</button></form>'
      : '')
  );
}
// In-house driver details. Saved before dispatch so "Self delivery" carries them.
function riderForm(o) {
  const editable =
    ['confirmed', 'crafting', 'out_for_delivery'].includes(o.orderStatus) &&
    (!o.courierMode || o.courierMode === 'self');
  const info = [o.riderName, o.riderPhone].filter(Boolean).join(' · ');
  if (!editable) return info ? '<p class="lg-rider">Rider · ' + esc(info) + '</p>' : '';
  return (
    '<details class="lg-rider"><summary>' +
    (info ? 'Rider · ' + esc(info) : 'Assign rider') +
    '</summary><form class="lg-form-grid" data-rider="' +
    esc(o._id) +
    '">' +
    input('riderName', 'Rider name', o.riderName, 'maxlength="80"') +
    input('riderPhone', 'Rider phone', o.riderPhone, 'inputmode="tel" maxlength="14"') +
    input('deliveryNotes', 'Delivery notes', o.deliveryNotes, 'maxlength="300"') +
    '<button class="lg-primary">Save rider</button></form></details>'
  );
}
function ridePanel(o) {
  const id = o._id,
    ready = o.orderStatus === 'crafting' && !o.dispatchPending && !o.refundState;
  return (
    (o.gatewayMode && o.gatewayMode !== 'live'
      ? '<p>Payment mode · ' + esc(o.gatewayMode) + '</p>'
      : '') +
    (o.paymentPending || o.dispatchPending || o.refundState === 'pending'
      ? '<p>Operation pending · check provider before retrying</p>'
      : '') +
    (['paid', 'advance_paid'].includes(o.paymentStatus) &&
    !o.refundState &&
    !o.dispatchPending &&
    o.orderStatus !== 'out_for_delivery'
      ? button(
          o.paymentMode === 'COD'
            ? 'Record refund'
            : o.paymentPlan === 'advance'
              ? 'Refund advance'
              : 'Refund payment',
          'refund:' + id + ':' + o.paymentMode
        )
      : '') +
    (o.orderStatus === 'delivered' && o.paymentStatus === 'pending' && o.paymentMode === 'COD'
      ? button('Confirm COD collected', 'collect:' + id)
      : '') +
    '<div data-active="' +
    (o.orderStatus === 'out_for_delivery') +
    '" id="ride-' +
    id +
    '">' +
    courier(o) +
    '</div>' +
    (o.orderStatus === 'out_for_delivery' && o.courierMode === 'sandbox'
      ? button('Advance test ride', 'simulate:' + id)
      : '') +
    (o.courierTrackingId
      ? ''
      : button('Get Courier Quotes', 'quotes:' + id + ':' + (ready ? 'ready' : 'preview')) +
        (ready ? button('Self delivery', 'dispatch:' + id + ':self_delivery') : '') +
        '<div id="quotes-' +
        id +
        '"></div>')
  );
}
async function quotes(id, state, sort) {
  const panel = el('#quotes-' + id);
  panel.textContent = 'Checking couriers…';
  const data = await api('delivery/quote', { orderId: id, sort });
  panel.innerHTML =
    '<h4>Live delivery &amp; test rides</h4>' +
    button(
      sort === 'fastest' ? 'Lowest fee first' : 'Fastest first',
      'quotes:' + id + ':' + state + ':' + (sort === 'fastest' ? 'fee' : 'fastest')
    ) +
    (state === 'ready' ? '' : '<p>Dispatch becomes available during crafting.</p>') +
    '<div class="lg-quotes">' +
    data.quotes
      .map(
        (q) =>
          '<div><b>' +
          esc(q.name) +
          '</b><br>' +
          esc(title(q.mode)) +
          (q.available
            ? '<p>' +
              money(q.fee) +
              '</p>Pickup · ' +
              (q.pickupEta ? q.pickupEta + ' min' : '—') +
              '<br>Delivery · ' +
              (q.deliveryEta ? q.deliveryEta + ' min' : '—') +
              (state === 'ready'
                ? button(
                    q.mode === 'sandbox' ? 'Run Test Ride' : 'Dispatch',
                    'dispatch:' + id + ':' + q.provider + ':' + q.mode + ':' + q.fee,
                    'lg-primary'
                  )
                : '')
            : '<p>Unavailable</p>') +
          '</div>'
      )
      .join('') +
    '</div>';
}
function orderCard(o) {
  const i = stages.indexOf(o.orderStatus),
    next = i < 0 ? null : stages[i + 1];
  return (
    '<article class="lg-box lg-order"><div class="lg-order-head"><div><small>' +
    esc(o.orderNumber) +
    '</small><h3>' +
    esc(o.customerName) +
    '</h3><span class="lg-phone">' +
    esc(o.customerPhone) +
    '</span></div>' +
    statusPill(o.orderStatus) +
    '</div><div class="lg-tags"><span class="lg-slot">' +
    esc(o.deliveryDate) +
    ' · ' +
    esc(o.deliverySlot) +
    '</span>' +
    pill(label(o.source || 'online'), 'info') +
    payPill(o) +
    pill(label(o.paymentMethod || 'cash'), 'gold') +
    (o.paymentMode === 'COD' ? '' : '<span class="lg-mode">' + esc(o.paymentMode) + '</span>') +
    '<strong class="lg-amount">' +
    money(o.total) +
    '</strong></div><p class="lg-address">' +
    formatAddress(o.deliveryAddress) +
    '</p>' +
    lines(o) +
    (o.customNotes ? '<p>' + esc(o.customNotes) + '</p>' : '') +
    '<details><summary>Status history</summary>' +
    o.statusHistory
      .map(
        (h) =>
          '<p>' +
          title(h.status) +
          ' · ' +
          new Date(h.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) +
          '</p>'
      )
      .join('') +
    '</details><div class="lg-actions">' +
    (next &&
    i !== 2 &&
    (!o.courierMode || o.courierMode === 'self') &&
    (o.paymentMode === 'COD' || ['paid', 'advance_paid'].includes(o.paymentStatus))
      ? button(
          next === 'delivered' && o.paymentMode === 'COD' && o.paymentStatus !== 'paid'
            ? 'Confirm COD & deliver'
            : next === 'delivered' && o.paymentStatus === 'advance_paid'
              ? 'Confirm balance & deliver'
              : 'Mark ' + title(next),
          'advance:' +
            o._id +
            ':' +
            next +
            ':' +
            (o.paymentStatus === 'paid'
              ? 'paid'
              : o.paymentStatus === 'advance_paid'
                ? 'BALANCE'
                : o.paymentMode),
          'lg-primary'
        )
      : '') +
    (i >= 0 && i < 3 && o.paymentStatus !== 'paid' && !o.razorpayOrderId && !o.dispatchPending
      ? button('Cancel', 'advance:' + o._id + ':cancelled', 'lg-quiet')
      : '') +
    wa(o.customerPhone, updateMessage(o), 'Send WhatsApp Update') +
    button('Print Slip', 'print:' + o._id) +
    (o.paymentMode === 'COD' &&
    o.orderStatus !== 'cancelled' &&
    !o.refundState &&
    !o.dispatchPending
      ? button(
          o.paymentStatus === 'paid' ? 'Edit payment' : 'Mark paid',
          'payment:' + o._id,
          'ops-gold'
        )
      : '') +
    '</div>' +
    balanceBlock(o) +
    riderForm(o) +
    ridePanel(o) +
    '</article>'
  );
}
const cards = (rows) =>
  '<div class="lg-list">' +
  (rows.length
    ? rows.map(orderCard).join('')
    : empty('No matching orders', 'Try another status, date or search.')) +
  '</div>';
const empty = (head, text, action = '') =>
  '<div class="lg-empty"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  icons.Products +
  '"/></svg><h3>' +
  esc(head) +
  '</h3><p>' +
  esc(text) +
  '</p>' +
  action +
  '</div>';
const pendingStates = ['placed', 'confirmed', 'crafting'];
const orderMatches = (o) =>
  !search ||
  [o.orderNumber, o.customerPhone, o.customerName].some((v) =>
    String(v).toLowerCase().includes(search.toLowerCase())
  );
function visibleOrders() {
  const f = new URLSearchParams(filters);
  return orderRows.filter(
    (o) =>
      orderMatches(o) && (f.get('status') !== 'pending' || pendingStates.includes(o.orderStatus))
  );
}
function chart(rows) {
  const days = [...Array(7)].map((_, n) => day(Date.now() - (6 - n) * 86400000));
  const data = days.map((d) => {
    const today = rows.filter((o) => day(o.createdAt) === d);
    return {
      d,
      n: today.length,
      r: today.reduce((a, o) => a + collectedAmount(o), 0),
    };
  });
  const maxN = Math.max(1, ...data.map((x) => x.n)),
    maxR = Math.max(1, ...data.map((x) => x.r));
  const x = (n) => 30 + n * 56;
  return (
    '<svg class="lg-chart" viewBox="0 0 420 170" role="img" aria-label="Orders and paid revenue, last 7 days">' +
    [0, 1, 2, 3]
      .map((n) => '<line x1="20" x2="410" y1="' + (20 + n * 35) + '" y2="' + (20 + n * 35) + '"/>')
      .join('') +
    data
      .map(
        (v, n) =>
          '<rect x="' +
          (x(n) - 12) +
          '" width="24" rx="5" y="' +
          (125 - (v.n / maxN) * 100) +
          '" height="' +
          (v.n / maxN) * 100 +
          '"><title>' +
          v.d +
          ': ' +
          v.n +
          ' orders</title></rect><text x="' +
          x(n) +
          '" y="148">' +
          v.d.slice(8) +
          '</text>'
      )
      .join('') +
    '<polyline points="' +
    data.map((v, n) => x(n) + ',' + (125 - (v.r / maxR) * 100)).join(' ') +
    '"/>' +
    data
      .map(
        (v, n) =>
          '<circle r="4" cx="' +
          x(n) +
          '" cy="' +
          (125 - (v.r / maxR) * 100) +
          '"><title>' +
          v.d +
          ': ' +
          money(v.r) +
          '</title></circle>'
      )
      .join('') +
    '</svg><div class="lg-legend"><span><i></i>Orders</span><span><i class="gold"></i>Paid revenue</span></div>'
  );
}
const kpiIcons = {
  'Today’s orders': icons.Orders,
  'Today’s revenue': 'M7 5h10M7 9h10M7 5c5 0 5 8 0 8h-1l7 6',
  'Pending crafting': icons.Products,
  'Out for delivery':
    'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a1.5 1.5 0 1 0 0-.1M17 19a1.5 1.5 0 1 0 0-.1',
  Delivered: 'M5 12l4 4 10-10',
  'Total revenue': 'M4 19h16M6 16V9M11 16V5M16 16v-4',
  'Deliveries today': 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  'Upcoming deliveries': 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15h6',
  'Balance due': 'M7 5h10M7 9h10M7 5c5 0 5 8 0 8h-1l7 6M4 20h16',
  'Low stock · disabled': 'M12 4 2 20h20L12 4Zm0 6v5m0 3v.1',
};
const ops = operations({
  view,
  run,
  shell,
  orders: () => orderRows,
  visible: visibleOrders,
  products: () => products,
  page: () => page,
  openOrders: () => {
    filters = '';
    search = '';
    return view('Orders');
  },
});
async function view(p) {
  page = p;
  if (p === 'Inventory') return ops.inventory();
  if (p === 'Vendors') return ops.suppliers();
  if (p === 'Dashboard') {
    const [d, rows, overview] = await Promise.all([
      get('dashboard'),
      get('orders'),
      get('analytics'),
    ]);
    orderRows = rows.reverse();
    shell(
      '<div class="lg-kpi">' +
        [
          ['Today’s orders', d.todayOrders],
          ['Today’s revenue', money(d.todayRevenue)],
          ['Pending crafting', d.pendingCrafting],
          ['Out for delivery', d.outForDelivery],
          ['Delivered', d.delivered],
          ['Total revenue', money(d.totalRevenue ?? 0)],
          ['Deliveries today', d.todayDeliveries ?? 0],
          ['Upcoming deliveries', d.upcomingDeliveries ?? 0],
          ['Balance due', money(d.balanceOutstanding ?? 0)],
          ['Low stock · disabled', (d.lowStockProducts ?? 0) + ' · ' + (d.disabledProducts ?? 0)],
        ]
          .map(
            ([k, v]) =>
              '<div class="lg-box lg-stat"><span class="lg-badge"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
              kpiIcons[k] +
              '"/></svg></span><span class="lg-stat-label">' +
              k +
              '</span><strong>' +
              v +
              '</strong></div>'
          )
          .join('') +
        '</div><div class="lg-two"><div class="lg-col"><section class="lg-box lg-card-gold"><div class="lg-row"><h3>Recent orders</h3>' +
        ibtn('All orders', 'Orders', 'lg-quiet') +
        '</div>' +
        (orderRows.length
          ? orderRows
              .slice(0, 6)
              .map(
                (o) =>
                  '<div class="lg-feed"><div><b>' +
                  esc(o.orderNumber) +
                  '</b><small>' +
                  esc(o.customerName) +
                  ' · ' +
                  esc(o.deliveryDate) +
                  '</small></div>' +
                  statusPill(o.orderStatus) +
                  ibtn('Dispatch / track', 'open:' + o.orderNumber, 'lg-quiet', 'Open') +
                  '</div>'
              )
              .join('')
          : empty('No orders yet', 'New orders appear here the moment customers check out.')) +
        '</section><section class="lg-box lg-card-gold"><h3>Orders &amp; revenue · last 7 days</h3>' +
        chart(orderRows) +
        '</section></div><div class="lg-col"><section class="lg-box lg-card-gold"><h3>Quick actions</h3><div class="lg-quick">' +
        newOrder() +
        ibtn('+ Add Garland', 'edit', 'lg-primary') +
        ibtn('View Pending Orders', 'pending', '') +
        ibtn('Courier & Payment Status', 'Settings', '') +
        ibtn('Store Settings', 'Settings', '') +
        '</div></section>' +
        (await integrations(true)) +
        '</div></div>' +
        analytics(overview),
      'Today in Hyderabad · Revenue includes collected payments for today’s orders.'
    );
  }
  if (p === 'Orders') {
    const f = new URLSearchParams(filters);
    const server = new URLSearchParams(filters);
    if (server.get('status') === 'pending') server.delete('status');
    orderRows = (await get('orders' + (server.size ? '?' + server : ''))).reverse();
    shell(
      '<div class="lg-actions ops-actions">' +
        newOrder() +
        button('Export CSV', 'export') +
        button('Revenue CSV', 'export-revenue') +
        '</div><form id="filter" class="lg-filter"><label>Status<select name="status"><option value="">Every status</option><option value="pending"' +
        (f.get('status') === 'pending' ? ' selected' : '') +
        '>Pending crafting</option>' +
        options([...stages, 'cancelled'], f.get('status')) +
        '</select></label>' +
        '<label>Source<select name="source"><option value="">All sources</option>' +
        ['online', 'whatsapp', 'walkin']
          .map(
            (x) =>
              '<option value="' +
              x +
              '" ' +
              (x === f.get('source') ? 'selected' : '') +
              '>' +
              label(x) +
              '</option>'
          )
          .join('') +
        '</select></label>' +
        '<label>Payment<select name="payment"><option value="">Any payment</option>' +
        ['pending', 'advance_paid', 'paid', 'refunded']
          .map(
            (x) =>
              '<option value="' +
              x +
              '"' +
              (x === f.get('payment') ? ' selected' : '') +
              '>' +
              {
                pending: 'Awaiting payment',
                advance_paid: 'Advance paid · balance due',
                paid: 'Paid orders',
                refunded: 'Refunded orders',
              }[x] +
              '</option>'
          )
          .join('') +
        '</select></label><label>Slot<select name="slot"><option value="">Any slot</option>' +
        slots
          .map(
            (x) =>
              '<option value="' +
              esc(x) +
              '"' +
              (x === f.get('slot') ? ' selected' : '') +
              '>' +
              esc(x) +
              '</option>'
          )
          .join('') +
        '</select></label>' +
        input('date', 'Delivery date', f.get('date'), 'type="date"') +
        '<label>Search<input type="search" id="order-search" name="q" placeholder="Order # or phone" autocomplete="off" value="' +
        esc(search) +
        '"></label><button class="lg-primary">Apply Filters</button></form><div id="results">' +
        cards(visibleOrders()) +
        '</div>',
      'Track, dispatch and refund every order.'
    );
  }
  if (p === 'Products') {
    products = await get('products');
    shell(
      stockNav() +
        '<div class="lg-toolbar"><input type="search" id="product-search" aria-label="Search garlands" placeholder="Search garlands..." autocomplete="off" value="' +
        esc(productQuery) +
        '"><select id="product-category" aria-label="Category filter"><option value="">All categories</option>' +
        (config?.categories || [])
          .map(
            (c) =>
              '<option value="' +
              esc(c) +
              '"' +
              (c === productCategory ? ' selected' : '') +
              '>' +
              esc(c) +
              '</option>'
          )
          .join('') +
        '</select>' +
        ibtn('Add product', 'edit', 'lg-primary', 'Plus') +
        '</div><div id="results">' +
        productCards() +
        '</div>',
      'Garlands shown on the storefront.'
    );
  }
  if (p === 'Customers') {
    const [users, rows] = await Promise.all([get('customers'), get('orders')]);
    customerRows = users.map((u) => {
      const mine = rows.filter((o) => o.customerPhone === u.phone);
      return {
        ...u,
        count: u.totalOrders,
        spent: u.totalSpent,
        last: mine
          .map((o) => o.createdAt)
          .sort()
          .at(-1),
      };
    });
    customerQuery = '';
    shell(
      '<div class="lg-kpi lg-kpi-2"><div class="lg-box lg-stat"><span class="lg-stat-label">Total customers</span><strong>' +
        customerRows.length +
        '</strong></div><div class="lg-box lg-stat"><span class="lg-stat-label">Repeat buyers</span><strong>' +
        customerRows.filter((u) => u.count > 1).length +
        '</strong></div></div>' +
        (customerRows.length
          ? '<div class="lg-toolbar"><input type="search" id="customer-search" aria-label="Search by name or phone" placeholder="Search by name or phone" autocomplete="off">' +
            button('Export CSV', 'export-customers') +
            '</div>'
          : '') +
        '<div id="results">' +
        customerTable() +
        '</div>',
      'Everyone who has ordered from Lavish Garlands.'
    );
  }
  if (p === 'Settings') {
    config = await get('settings');
    shell(
      '<div class="lg-settings"><form class="lg-box lg-card-gold lg-form-grid" id="settings">' +
        input('pickupAddress', 'Pickup address', config.pickupAddress) +
        input('whatsapp', 'WhatsApp · country code and number', config.whatsapp) +
        input(
          'deliveryFee',
          'Delivery fee (₹)',
          config.deliveryFee,
          'type="number" required min="0"'
        ) +
        input(
          'freeDeliveryThreshold',
          'Free delivery from (₹)',
          config.freeDeliveryThreshold,
          'type="number" required min="0"'
        ) +
        input('pincodes', 'Serviceable PIN codes, comma separated', config.pincodes.join(', ')) +
        input('categories', 'Categories, comma separated', config.categories.join(', ')) +
        '<label>Delivery zones · one per line: Name | fee | PIN, PIN<textarea name="zones" rows="4" placeholder="Ghatkesar | 49 | 501301">' +
        esc(zoneText(config.zones)) +
        '</textarea><small>PINs not in a zone use the flat delivery fee.</small></label>' +
        input(
          'sameDayCutoff',
          'Same-day order cutoff (IST, blank = none)',
          config.sameDayCutoff,
          'type="time"'
        ) +
        input(
          'blockedDates',
          'No-delivery dates, comma separated (YYYY-MM-DD)',
          (config.blockedDates || []).join(', '),
          ''
        ) +
        '<fieldset><legend>Delivery slots</legend>' +
        slots
          .map(
            (s) =>
              '<label><input type="checkbox" value="' +
              s +
              '" name="slot" ' +
              (config.deliverySlots.includes(s) ? 'checked' : '') +
              '>' +
              s +
              '</label>'
          )
          .join('') +
        '</fieldset><fieldset><legend>Advance payment</legend><label><input type="checkbox" name="advancePaymentEnabled"' +
        (config.advancePaymentEnabled ? ' checked' : '') +
        '> Let customers pay part online and the rest on delivery</label>' +
        input(
          'advancePercent',
          'Advance (% of order total)',
          config.advancePercent ?? 50,
          'type="number" required min="10" max="90" step="1"'
        ) +
        input(
          'advanceMinOrder',
          'Minimum order for advance (₹)',
          config.advanceMinOrder ?? 0,
          'type="number" required min="0" step="1"'
        ) +
        '</fieldset><div class="lg-savebar"><button class="lg-primary">Save settings</button></div></form><div>' +
        (await integrations()) +
        '</div></div>',
      'Delivery, support and catalogue rules for the storefront.'
    );
  }
}
function productCards() {
  const q = productQuery.toLowerCase();
  const rows = products.filter(
    (v) =>
      (!q ||
        (v.name + ' ' + v.category + ' ' + (v.tags || []).join(' ')).toLowerCase().includes(q)) &&
      (!productCategory || v.category === productCategory)
  );
  return rows.length
    ? '<div class="lg-grid">' +
        rows
          .map(
            (v) =>
              '<article class="lg-box lg-product"><img crossorigin="anonymous" class="lg-thumb" alt="" src="' +
              esc(imageUrl(v.images[0])) +
              '"><div class="lg-product-body"><div class="lg-tags">' +
              stockBadge(v) +
              pill(v.category, 'gold') +
              pill(v.isActive ? 'Active' : 'Inactive', v.isActive ? 'ok' : 'warn') +
              ((v.variants || []).length ? pill(v.variants.length + ' options', 'info') : '') +
              '</div><h3>' +
              esc(v.name) +
              '</h3><strong class="lg-amount">' +
              money(v.price) +
              '</strong><div class="lg-actions">' +
              button('Adjust stock', 'stock:' + v._id) +
              ibtn('Edit', 'edit:' + v._id, '', 'Edit') +
              ibtn(v.isActive ? 'Deactivate' : 'Reactivate', 'toggle:' + v._id, 'lg-quiet', 'Off') +
              '</div></div></article>'
          )
          .join('') +
        '</div>'
    : empty('No garlands found', 'Adjust the search or add a new garland to your catalogue.');
}
let customerQuery = '';
function customerTable() {
  const q = customerQuery.toLowerCase();
  const rows = customerRows.filter((u) => !q || (u.name + ' ' + u.phone).toLowerCase().includes(q));
  if (!customerRows.length)
    return empty(
      'No customers yet',
      'Customers appear here after their first sign-up. Add a few garlands and share your store link on WhatsApp to get started.',
      ibtn('Add product', 'edit', 'lg-primary', 'Plus')
    );
  if (!rows.length) return empty('No matches', 'Check the name or phone number.');
  return (
    '<div class="lg-tablewrap"><table class="lg-table"><thead><tr><th>Name</th><th>Phone</th><th>Orders</th><th>Total spent</th><th>Last order</th><th>Actions</th></tr></thead><tbody>' +
    rows
      .map(
        (u) =>
          '<tr><td data-label="Name"><b>' +
          esc(u.name) +
          '</b><small>' +
          esc(u.email) +
          '</small></td><td data-label="Phone">' +
          esc(u.phone) +
          '</td><td data-label="Orders">' +
          u.count +
          '</td><td data-label="Total spent" class="lg-amount">' +
          money(u.spent) +
          '</td><td data-label="Last order">' +
          (u.last ? esc(day(u.last)) : '—') +
          '</td><td data-label="Actions" class="lg-actions">' +
          button('Order history', 'history:' + u._id) +
          wa(u.phone, 'Hello ' + u.name + ', thank you for choosing Lavish Garlands.') +
          '</td></tr>'
      )
      .join('') +
    '</tbody></table></div>'
  );
}
function edit(v = {}) {
  page = 'Products';
  shell(
    '<form class="lg-box lg-card-gold lg-form-grid" id="product" data-id="' +
      (v._id || '') +
      '">' +
      stockFields(v) +
      input('name', 'Product name', v.name) +
      input('slug', 'URL slug', v.slug, 'pattern="[a-z0-9-]+"') +
      '<label>Category<select name="category">' +
      options(config.categories, v.category) +
      '</select></label>' +
      ['price', 'mrp', 'leadTimeHours']
        .map((k) =>
          input(
            k,
            { price: 'Price (₹)', mrp: 'MRP (₹)', leadTimeHours: 'Preparation hours' }[k],
            v[k] ?? (k === 'leadTimeHours' ? 12 : ''),
            'required type="number" min="0"'
          )
        )
        .join('') +
      '<label>Description<textarea name="description" required>' +
      esc(v.description) +
      '</textarea></label>' +
      input('freshnessNote', 'Freshness note', v.freshnessNote, '') +
      input('tags', 'Tags', (v.tags || []).join(', '), '') +
      '<label>Options · one per line: Label | price | SKU | off (optional)<textarea name="variants" rows="4" placeholder="3 ft | 1500 | RV-3FT">' +
      esc(variantText(v.variants)) +
      '</textarea><small>Leave empty to sell at one price. Add "off" to hide an option.</small></label>' +
      '<label><input type="checkbox" name="featured" ' +
      (v.isFeatured ? 'checked' : '') +
      '> Featured</label><label>Photo · JPEG, WebP or PNG<input type="file" accept="image/jpeg,image/webp,image/png" name="photo" ' +
      (v._id || mobile ? '' : 'required') +
      '></label>' +
      (mobile
        ? '<label>Take a photo<input type="file" name="camera" accept="image/*" capture="environment"></label>'
        : '') +
      '<div class="lg-savebar"><button class="lg-primary">Save product</button></div></form>',
    'Photos are optimised on upload.'
  );
}
async function compress(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12000000)
    throw Error('Choose a PNG, JPEG or WebP under 12 MB');
  const img = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    for (let size = 1280; size >= 320; size = Math.floor(size * 0.76)) {
      const scale = Math.min(1, size / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
      if (blob && blob.size <= 200 * 1024) return blob;
    }
    throw Error('Choose a smaller photo');
  } finally {
    img.close();
  }
}
async function submit(f) {
  const b = formData(f);
  if (f.id === 'identity') {
    const data = await api('catalog.json');
    if (!data.online) throw Error('The administration API is not connected.');
    await authenticate(f, false, 'admin');
    config = await get('settings');
    return view('Dashboard');
  }
  if (f.id === 'filter') {
    const { q = '', ...rest } = b;
    search = q.trim();
    filters = '?' + new URLSearchParams(Object.entries(rest).filter(([, v]) => v));
    return view('Orders');
  }
  if (f.dataset.balance) {
    await api('admin/orders/' + f.dataset.balance + '/balance', { method: b.method });
    await view(page === 'Dashboard' ? page : 'Orders');
    msg.textContent = 'Balance collected';
    return;
  }
  if (f.dataset.rider) {
    await api(
      'admin/orders/' + f.dataset.rider + '/rider',
      { riderName: b.riderName, riderPhone: b.riderPhone, deliveryNotes: b.deliveryNotes },
      'PATCH'
    );
    await view(page === 'Dashboard' ? page : 'Orders');
    msg.textContent = 'Rider saved';
    return;
  }
  if (f.id === 'settings') {
    const { slot, zones, blockedDates, ...fields } = b;
    if (!slot) throw Error('Select a slot');
    config = await api(
      'admin/settings',
      {
        ...fields,
        pincodes: csv(b.pincodes),
        categories: csv(b.categories),
        deliveryFee: +b.deliveryFee,
        freeDeliveryThreshold: +b.freeDeliveryThreshold,
        advancePaymentEnabled: !!b.advancePaymentEnabled,
        advancePercent: +b.advancePercent,
        advanceMinOrder: +b.advanceMinOrder,
        deliverySlots: new FormData(f).getAll('slot'),
        zones: parseZones(zones),
        blockedDates: csv(blockedDates),
        sameDayCutoff: b.sameDayCutoff,
      },
      'PATCH'
    );
    await view('Settings');
    msg.textContent = 'Settings saved';
  }
  if (f.id === 'product') {
    const id = f.dataset.id;
    if (b.camera?.size) b.photo = b.camera;
    delete b.camera;
    if (!id && !b.photo.size) throw Error('Select a photo or use the camera');
    const images = b.photo.size
      ? [(await api('admin/photos', await compress(b.photo))).url]
      : products.find((v) => v._id === id).images;
    delete b.photo;
    await api(
      'admin/products' + (id ? '/' + id : ''),
      {
        ...b,
        images,
        price: +b.price,
        mrp: +b.mrp,
        leadTimeHours: +b.leadTimeHours,
        stockQty: +b.stockQty,
        lowStockThreshold: +b.lowStockThreshold,
        trackStock: !!b.trackStock,
        expectedStock: products.find((p) => p._id === id)?.stockQty,
        isFeatured: !!b.featured,
        tags: csv(b.tags),
        variants: parseVariants(b.variants),
      },
      id ? 'PATCH' : 'POST'
    );
    await view('Products');
  }
}
let toast;
async function run(fn) {
  if (busy) return;
  busy = true;
  msg.textContent = '';
  clearTimeout(toast);
  try {
    await fn();
  } catch (e) {
    if (!sessionStorage.getItem(key)) login();
    msg.textContent = e.message;
  } finally {
    busy = false;
    toast = setTimeout(() => (msg.textContent = ''), 8000);
  }
}
root.onsubmit = (e) => {
  e.preventDefault();
  run(() => submit(e.target));
};
const onAction = (e) => {
  const action = e.target.closest('[data-do]')?.dataset.do;
  if (!action) return;
  const [op, id, status, mode, fee] = action.split(':');
  run(async () => {
    if (pages.includes(op)) {
      filters = '';
      search = '';
      await view(op);
    }
    if (op === 'pending') {
      filters = '?status=pending';
      search = '';
      await view('Orders');
    }
    if (op === 'open') {
      filters = '';
      search = id;
      await view('Orders');
    }
    if (op === 'export-customers')
      return downloadCsv('customers', [
        ['Name', 'Phone', 'Email', 'Orders', 'Total spent INR', 'Last order'],
        ...customerRows.map((u) => [
          u.name,
          u.phone,
          u.email,
          u.count,
          u.spent,
          u.last ? day(u.last) : '',
        ]),
      ]);
    if (op === 'edit') edit(products.find((x) => x._id === id));
    if (op === 'toggle') {
      const path = 'admin/products/' + id;
      if (products.find((x) => x._id === id).isActive) await api(path, undefined, 'DELETE');
      else await api(path, { isActive: true }, 'PATCH');
      await view('Products');
    }
    if (op === 'history') {
      orderRows = (await get('orders?customerId=' + id)).reverse();
      shell(button('Back to customers', 'Customers') + cards(orderRows));
    }
    await ops.action(op, id);
    if (op === 'quotes') return quotes(id, status, mode);
    if (['dispatch', 'refund', 'simulate', 'collect'].includes(op)) {
      if (
        op === 'dispatch' &&
        mode === 'live' &&
        !confirm('Book a real ' + title(status) + ' ride for ' + money(fee) + '?')
      )
        return;
      if (
        op === 'refund' &&
        !confirm(
          status === 'COD' ? 'Confirm payment has been returned in full?' : 'Issue a full refund?'
        )
      )
        return;
      if (op === 'collect' && !confirm('Confirm receipt of the full order amount?')) return;
      await api('admin/orders/' + id + '/' + op, {
        provider: status,
        fee: Number(fee),
        testRide: mode === 'sandbox',
      });
      return view(page === 'Dashboard' ? page : 'Orders');
    }
    if (op === 'advance') {
      if (status === 'cancelled' && !confirm('Cancel this order?')) return;
      if (
        status === 'delivered' &&
        mode === 'COD' &&
        !confirm('Has the full COD payment been collected?')
      )
        return;
      if (
        status === 'delivered' &&
        mode === 'BALANCE' &&
        !confirm('Has the remaining balance been collected in cash?')
      )
        return;
      await api(
        'admin/orders/' + id,
        { orderStatus: status, cashCollected: status === 'delivered' },
        'PATCH'
      );
      await view(page === 'Dashboard' ? page : 'Orders');
    }
  });
};
root.onclick = onAction;
el('#nav').onclick = onAction;
root.oninput = (e) => {
  const out = el('#results');
  if (!out) return;
  if (e.target.id === 'order-search') {
    search = e.target.value.trim();
    out.innerHTML = cards(visibleOrders());
  }
  if (e.target.id === 'product-search' || e.target.id === 'product-category') {
    productQuery = el('#product-search').value.trim();
    productCategory = el('#product-category').value;
    out.innerHTML = productCards();
  }
  if (e.target.id === 'customer-search') {
    customerQuery = e.target.value.trim();
    out.innerHTML = customerTable();
  }
};
el('#logout').onclick = () => {
  sessionStorage.removeItem(key);
  location.reload();
};
if (sessionStorage.getItem(key))
  run(async () => {
    config = await get('settings');
    await view('Dashboard');
  });
else login();

setInterval(async () => {
  if (busy || document.hidden || !sessionStorage.getItem(key)) return;
  const active = [...root.querySelectorAll('[id^="ride-"]')].filter(
    (n) => n.dataset.active === 'true' && n.querySelector('.lg-ride')
  );
  for (const n of active) {
    try {
      const o = await api('orders/' + n.id.slice(5) + '/track');
      if (n.isConnected && !busy && n.innerHTML !== courier(o)) {
        n.innerHTML = courier(o);
        if (
          ['delivered', 'cancelled'].includes(o.orderStatus) &&
          ['Orders', 'Dashboard'].includes(page)
        )
          return await view(page);
      }
    } catch {
      return;
    }
  }
}, 15000);

export function backFromAdmin() {
  if (!sessionStorage.getItem(key)) return false;
  if (busy) return true;
  const target = el('#product')
    ? 'Products'
    : page === 'Customers' && root.querySelector('[data-do="Customers"]:not(.lg-selected)')
      ? 'Customers'
      : page !== 'Dashboard'
        ? 'Dashboard'
        : null;
  if (!target) return false;
  run(() => view(target));
  return true;
}
if (mobile) {
  root.addEventListener('change', (e) => {
    if (e.target.files?.length && ['photo', 'camera'].includes(e.target.name)) {
      const other = e.target.name === 'camera' ? 'photo' : 'camera';
      e.target.form.elements[other].value = '';
    }
  });
  setInterval(async () => {
    if (document.hidden || busy || page !== 'Dashboard' || !sessionStorage.getItem(key)) return;
    const panel = root.querySelector('.lg-kpi');
    if (!panel) return;
    try {
      const d = await get('dashboard');
      const values = [
        d.todayOrders,
        money(d.todayRevenue),
        d.pendingCrafting,
        d.outForDelivery,
        d.delivered,
      ];
      panel.querySelectorAll('strong').forEach((n, i) => {
        n.textContent = values[i];
      });
    } catch {
      if (!sessionStorage.getItem(key)) login();
    }
  }, 30000);
}
