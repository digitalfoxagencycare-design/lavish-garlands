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
} from './client.js';
const root = el('#workspace'),
  msg = el('#feedback-admin');
const pages = ['Dashboard', 'Orders', 'Products', 'Customers', 'Settings'];
const slots = ['Morning 6-9 AM', 'Midday 9 AM-1 PM', 'Afternoon 1-5 PM', 'Evening 5-9 PM'];
const csv = (v) =>
  v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
let page,
  config,
  products = [],
  filters = '',
  busy = false;
const get = (path) => api('admin/' + path);
function login() {
  sessionStorage.removeItem(key);
  el('#logout').hidden = true;
  root.innerHTML =
    '<div class="lg-login"><h1>Florist sign in</h1><p>Manage orders, arrangements and delivery.</p>' +
    loginForm() +
    '</div>';
}
function shell(content) {
  el('#logout').hidden = false;
  root.innerHTML =
    '<div class="lg-chips">' +
    pages.map((p) => button(p, p, p === page ? 'lg-selected' : '')).join('') +
    '</div><h2>' +
    esc(page) +
    '</h2>' +
    content;
}
async function integrations() {
  const states = await get('integrations');
  return (
    '<section class="lg-box"><h3>Courier &amp; Payment Settings</h3><small>Credential configuration · availability checked at request time</small><div class="lg-quotes">' +
    Object.entries(states)
      .map(
        ([k, v]) =>
          '<div><b>' +
          esc(title(k)) +
          '</b><br>' +
          {
            live: 'Connected · Live',
            test: 'Connected · Test',
            sandbox: 'Sandbox Mode',
            mock: 'Sandbox Mode',
            disabled: 'Not configured',
          }[v] +
          '</div>'
      )
      .join('') +
    '</div></section>'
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
    (o.paymentStatus === 'paid' &&
    !o.refundState &&
    !o.dispatchPending &&
    o.orderStatus !== 'out_for_delivery'
      ? button(
          o.paymentMode === 'COD' ? 'Record cash refund' : 'Refund payment',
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
    '<div class="lg-box"><small>' +
    esc(o.orderNumber) +
    '</small><h3>' +
    title(o.orderStatus) +
    '</h3><b>' +
    esc(o.customerName) +
    ' · ' +
    esc(o.customerPhone) +
    '</b><p>' +
    formatAddress(o.deliveryAddress) +
    '</p><b>' +
    esc(o.deliveryDate) +
    ' · ' +
    esc(o.deliverySlot) +
    '</b>' +
    lines(o) +
    '<p>' +
    money(o.total) +
    ' · ' +
    o.paymentMode +
    ' · ' +
    o.paymentStatus +
    '</p><details><summary>Status history</summary>' +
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
    '</details>' +
    (next &&
    i !== 2 &&
    (!o.courierMode || o.courierMode === 'self') &&
    (o.paymentMode === 'COD' || o.paymentStatus === 'paid')
      ? button(
          next === 'delivered' && o.paymentMode === 'COD'
            ? 'Confirm COD & deliver'
            : 'Mark ' + title(next),
          'advance:' + o._id + ':' + next + ':' + o.paymentMode,
          'lg-primary'
        )
      : '') +
    (i >= 0 && i < 3 && !o.razorpayOrderId && !o.dispatchPending
      ? button('Cancel', 'advance:' + o._id + ':cancelled')
      : '') +
    ridePanel(o) +
    '</div>'
  );
}
const cards = (rows) =>
  '<div class="lg-list">' +
  (rows.length ? rows.map(orderCard).join('') : '<p>No matching orders.</p>') +
  '</div>';
async function view(p) {
  page = p;
  if (p === 'Dashboard') {
    const d = await get('dashboard');
    shell(
      '<p>Today in Hyderabad · Revenue includes collected payments for today’s orders.</p><div class="lg-kpi">' +
        [
          ['Today’s orders', d.todayOrders],
          ['Today’s revenue', money(d.todayRevenue)],
          ['Pending crafting', d.pendingCrafting],
          ['Out for delivery', d.outForDelivery],
          ['Delivered', d.delivered],
        ]
          .map(([k, v]) => '<div class="lg-box">' + k + '<strong>' + v + '</strong></div>')
          .join('') +
        '</div>' +
        (await integrations()) +
        '<h3>Recent orders</h3>' +
        cards((await get('orders')).reverse().slice(0, 6))
    );
  }
  if (p === 'Orders') {
    const f = new URLSearchParams(filters);
    shell(
      '<form id="filter"><label>Status<select name="status"><option value="">Every status</option>' +
        options([...stages, 'cancelled'], f.get('status')) +
        '</select></label>' +
        input('date', 'Delivery date', f.get('date'), 'type="date"') +
        '<button>Apply filters</button></form>' +
        cards((await get('orders' + filters)).reverse())
    );
  }
  if (p === 'Products') {
    products = await get('products');
    shell(
      button('Add product', 'edit', 'lg-primary') +
        '<div class="lg-list">' +
        products
          .map(
            (v) =>
              '<div class="lg-box"><img crossorigin="anonymous" class="lg-thumb" alt="" src="' +
              esc(imageUrl(v.images[0])) +
              '"><h3>' +
              esc(v.name) +
              '</h3><p>' +
              esc(v.category) +
              ' · ' +
              money(v.price) +
              ' · ' +
              (v.isActive ? 'Active' : 'Inactive') +
              '</p>' +
              button('Edit', 'edit:' + v._id) +
              button(v.isActive ? 'Deactivate' : 'Reactivate', 'toggle:' + v._id) +
              '</div>'
          )
          .join('') +
        '</div>'
    );
  }
  if (p === 'Customers') {
    const users = await get('customers');
    shell(
      '<div class="lg-list">' +
        users
          .map(
            (u) =>
              '<div class="lg-box"><b>' +
              esc(u.name) +
              '</b><p>' +
              esc(u.phone) +
              ' · ' +
              esc(u.email) +
              '</p>' +
              button('Order history', 'history:' + u._id) +
              '</div>'
          )
          .join('') +
        '</div>'
    );
  }
  if (p === 'Settings') {
    config = await get('settings');
    shell(
      (await integrations()) +
        '<form class="lg-box" id="settings">' +
        input('pickupAddress', 'Pickup address', config.pickupAddress) +
        input('whatsapp', 'WhatsApp · country code and number', config.whatsapp) +
        input('pincodes', 'Serviceable PIN codes, comma separated', config.pincodes.join(', ')) +
        input('categories', 'Categories, comma separated', config.categories.join(', ')) +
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
        '</fieldset><button class="lg-primary">Save settings</button></form>'
    );
  }
}
function edit(v = {}) {
  shell(
    '<form class="lg-box" id="product" data-id="' +
      (v._id || '') +
      '">' +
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
      '<label><input type="checkbox" name="featured" ' +
      (v.isFeatured ? 'checked' : '') +
      '> Featured</label><label>Photo · JPEG, WebP or PNG<input type="file" accept="image/jpeg,image/webp,image/png" name="photo" ' +
      (v._id || mobile ? '' : 'required') +
      '></label>' +
      (mobile
        ? '<label>Take a photo<input type="file" name="camera" accept="image/*" capture="environment"></label>'
        : '') +
      '<button class="lg-primary">Save product</button></form>'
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
    filters = '?' + new URLSearchParams(b);
    return view('Orders');
  }
  if (f.id === 'settings') {
    const { slot, ...fields } = b;
    if (!slot) throw Error('Select a slot');
    config = await api(
      'admin/settings',
      {
        ...fields,
        pincodes: csv(b.pincodes),
        categories: csv(b.categories),
        deliveryFee: +b.deliveryFee,
        freeDeliveryThreshold: +b.freeDeliveryThreshold,
        deliverySlots: new FormData(f).getAll('slot'),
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
        isFeatured: !!b.featured,
        tags: csv(b.tags),
      },
      id ? 'PATCH' : 'POST'
    );
    await view('Products');
  }
}
async function run(fn) {
  if (busy) return;
  busy = true;
  msg.textContent = '';
  try {
    await fn();
  } catch (e) {
    if (!sessionStorage.getItem(key)) login();
    msg.textContent = e.message;
  } finally {
    busy = false;
  }
}
root.onsubmit = (e) => {
  e.preventDefault();
  run(() => submit(e.target));
};
root.onclick = (e) => {
  const action = e.target.closest('[data-do]')?.dataset.do;
  if (!action) return;
  const [op, id, status, mode, fee] = action.split(':');
  run(async () => {
    if (pages.includes(op)) {
      filters = '';
      await view(op);
    }
    if (op === 'edit') edit(products.find((x) => x._id === id));
    if (op === 'toggle') {
      const path = 'admin/products/' + id;
      if (products.find((x) => x._id === id).isActive) await api(path, undefined, 'DELETE');
      else await api(path, { isActive: true }, 'PATCH');
      await view('Products');
    }
    if (op === 'history')
      shell(
        button('Back to customers', 'Customers') +
          cards((await get('orders?customerId=' + id)).reverse())
      );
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
          status === 'COD' ? 'Confirm cash has been returned in full?' : 'Issue a full refund?'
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
      await api(
        'admin/orders/' + id,
        { orderStatus: status, cashCollected: status === 'delivered' },
        'PATCH'
      );
      await view(page === 'Dashboard' ? page : 'Orders');
    }
  });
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
