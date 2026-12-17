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
  key,
  loginForm,
  authenticate,
  formData,
  stages,
  title,
  lines,
  formatAddress,
  courier,
} from './client.js?v=20261218';
const drawer = el('#drawer'),
  panel = el('#panel'),
  message = el('#shop-message'),
  grid = el('#florals');
let products = [],
  store,
  gateway = 'disabled',
  online = false,
  category = 'All',
  signup = false,
  afterLogin,
  watch,
  selected,
  pin = '',
  date = '',
  slot = '',
  busy = false;
const saved = () => {
  try {
    return JSON.parse(sessionStorage.getItem('lg-bag')) || [];
  } catch {
    return [];
  }
};
let bag = saved();
const itemOf = (l) => products.find((p) => p.slug === l.slug);
const activeVariants = (p) => (p?.variants || []).filter((v) => v.isActive);
// Price and option label for a bag line, or null when the product or option is gone.
function lineOf(l) {
  const p = itemOf(l);
  if (!p) return null;
  if (!(p.variants || []).length) return l.sku ? null : { p, price: p.price, label: '' };
  const v = activeVariants(p).find((x) => x.sku === l.sku);
  return v ? { p, price: v.price, label: v.label } : null;
}
const lineName = (l) => itemOf(l).name + (lineOf(l)?.label ? ' · ' + lineOf(l).label : '');
const fromPrice = (p) => {
  const prices = activeVariants(p).map((v) => v.price);
  return prices.length ? 'From ' + money(Math.min(...prices)) : money(p.price);
};
const count = () => {
  sessionStorage.setItem('lg-bag', JSON.stringify(bag));
  el('#shop-bag').textContent = 'Bag (' + bag.reduce((a, l) => a + l.qty, 0) + ')';
};
const image = (p) =>
  '<img crossorigin="anonymous" src="' +
  esc(imageUrl(p.images[0])) +
  '" alt="' +
  esc(p.name) +
  '" loading="lazy">';
const support = (msg) =>
  '<a class="lg-primary" target="_blank" rel="noopener" href="https://wa.me/' +
  store.whatsapp +
  '?text=' +
  encodeURIComponent(msg) +
  '">WhatsApp support</a>';
function render() {
  const q = el('#find-flower').value.trim().toLowerCase();
  el('#categories').innerHTML = ['All', ...store.categories]
    .map((c) => button(c, 'filter:' + c, c === category ? 'lg-selected' : ''))
    .join('');
  el('#shop h2').textContent = q
    ? 'Search results'
    : category === 'All'
      ? 'Featured wedding garlands'
      : category;
  const items = products.filter(
    (p) =>
      (category === 'All' || p.category === category) &&
      [p.name, p.category, ...p.tags].join(' ').toLowerCase().includes(q)
  );
  grid.innerHTML =
    items
      .map(
        (p) =>
          '<div class="lg-card"><button type="button" class="lg-detail" data-do="item:' +
          esc(p.slug) +
          '">' +
          image(p) +
          '<span>' +
          esc(p.name) +
          '</span></button><small class="lg-slot-badge">Delivery slots · ready in ' +
          p.leadTimeHours +
          ' hrs</small><div class="lg-row"><b>' +
          fromPrice(p) +
          '</b>' +
          (p.trackStock && p.stockQty === 0
            ? '<button disabled>Out of stock</button>'
            : (p.variants || []).length
              ? button('Choose option', 'item:' + p.slug)
              : button('+ Quick add', 'add:' + p.slug)) +
          '</div></div>'
      )
      .join('') || '<p>No matching flowers. Try another name.</p>';
}
function show(html) {
  clearInterval(watch);
  message.textContent = '';
  panel.innerHTML = html;
  if (!drawer.open) drawer.showModal();
  drawer.scrollTop = 0;
}
function schedule() {
  return (
    input(
      'pin',
      'Hyderabad PIN code',
      pin,
      'required pattern="[0-9]{6}" inputmode="numeric" maxlength="6"'
    ) +
    '<output id="pin-result"></output>' +
    input(
      'date',
      'Delivery date · IST',
      date,
      'type="date" min="' +
        new Date(Date.now() + 19800000).toISOString().slice(0, 10) +
        '" required'
    ) +
    '<label>Delivery slot<select name="slot">' +
    options(store.deliverySlots, slot) +
    '</select></label>'
  );
}
function detail(p) {
  selected = p;
  show(
    image(p) +
      '<small>' +
      esc(p.category) +
      '</small><h2>' +
      esc(p.name) +
      '</h2><b>' +
      fromPrice(p) +
      '</b><p>' +
      esc(p.description) +
      '</p><p>' +
      esc(p.freshnessNote) +
      ' Allow ' +
      p.leadTimeHours +
      ' hours.</p><form id="detail">' +
      (activeVariants(p).length
        ? '<label>Option<select name="variant" required>' +
          activeVariants(p)
            .map(
              (v) =>
                '<option value="' +
                esc(v.sku) +
                '">' +
                esc(v.label) +
                ' · ' +
                money(v.price) +
                '</option>'
            )
            .join('') +
          '</select></label>'
        : (p.variants || []).length
          ? '<p>All options are currently unavailable.</p>'
          : '') +
      schedule() +
      input('note', 'Colour or length preference', '', 'maxlength="300"') +
      '<button class="lg-primary">Add to bag</button></form>'
  );
}
function ensureAvailable(p) {
  if (
    p?.trackStock &&
    bag.filter((i) => i.slug === p.slug).reduce((n, i) => n + i.qty, 0) >= p.stockQty
  )
    throw Error('Only ' + p.stockQty + ' available for ' + p.name);
}
function add(p, note = '', sku) {
  if ((p.variants || []).length && !activeVariants(p).some((v) => v.sku === sku))
    throw Error('Choose an available option for ' + p.name);
  ensureAvailable(p);
  const row = bag.find((l) => l.slug === p.slug && l.customNote === note && l.sku === sku);
  if (row) row.qty = Math.min(99, row.qty + 1);
  else bag.push({ slug: p.slug, qty: 1, customNote: note, ...(sku ? { sku } : {}) });
  count();
  cart();
}
const subtotal = () => bag.reduce((s, l) => s + l.qty * lineOf(l).price, 0);
// Zone fee for the chosen PIN, else the flat fee (mirrors the API).
const zoneFee = (code) =>
  (store.zones || []).find((z) => z.pincodes.includes(code))?.fee ?? store.deliveryFee;
function summary() {
  const sum = subtotal(),
    fee = sum >= store.freeDeliveryThreshold ? 0 : zoneFee(pin);
  return (
    '<div class="lg-summary"><p>Flowers · ' +
    money(sum) +
    '<br>Delivery · ' +
    money(fee) +
    '</p><strong>Total ' +
    money(sum + fee) +
    '</strong></div>'
  );
}
function cart() {
  const missing = bag.some((l) => !lineOf(l));
  show(
    '<h2>Your bag</h2>' +
      bag
        .map((l, i) => {
          const p = itemOf(l);
          return (
            '<div class="lg-line">' +
            (p ? image(p) : '') +
            '<div><b>' +
            esc(lineOf(l) ? lineName(l) : p?.name || 'Unavailable') +
            '</b><p>' +
            esc(l.customNote) +
            '</p>' +
            button('−', 'less:' + i) +
            ' ' +
            l.qty +
            ' ' +
            button('+', 'more:' + i) +
            '</div><b>' +
            (lineOf(l) ? money(lineOf(l).price * l.qty) : '') +
            '</b></div>'
          );
        })
        .join('') +
      (!bag.length
        ? '<p>Your bag is empty.</p>'
        : missing
          ? '<p>Remove unavailable flowers before checkout.</p>'
          : summary() +
            (online
              ? button('Checkout', 'checkout', 'lg-primary')
              : support(
                  'Please confirm availability for ' +
                    bag.map((l) => l.qty + ' × ' + lineName(l) + ' ' + l.customNote).join(', ') +
                    ' ' +
                    date +
                    ' ' +
                    slot +
                    ' ' +
                    pin
                ))) +
      button('Continue shopping', 'close')
  );
}
function identity() {
  show(
    '<h2>' +
      (signup ? 'Create account' : 'Welcome back') +
      '</h2>' +
      loginForm(signup) +
      button(signup ? 'Already registered? Sign in' : 'Create an account', 'switch')
  );
}
async function authorized(next) {
  afterLogin = next;
  if (!online) return show('<h2>Order support</h2>' + support('I need help with my order.'));
  if (!sessionStorage.getItem(key)) return identity();
  try {
    await next(await api('me'));
  } catch (e) {
    if (!sessionStorage.getItem(key)) identity();
    else throw e;
  }
}
function checkout(user) {
  const a = user.addresses[0] || {};
  pin = pin || a.pincode || '';
  show(
    '<h2>Delivery details</h2><p>' +
      esc(user.name) +
      ' · ' +
      esc(user.phone) +
      '</p><form id="pay">' +
      input('line1', 'House, street or venue', a.line1) +
      input('landmark', 'Landmark', a.landmark, 'maxlength="120"') +
      input('area', 'Area', a.area) +
      input('city', 'City', a.city || 'Hyderabad') +
      '<details><summary>Delivery coordinates (optional)</summary>' +
      input('lat', 'Latitude', a.lat, 'type="number" step="any" min="-90" max="90"') +
      input('lng', 'Longitude', a.lng, 'type="number" step="any" min="-180" max="180"') +
      '</details>' +
      schedule() +
      '<label><input type="checkbox" name="save"> Save address</label><h3>Order summary</h3>' +
      bag
        .map(
          (l) =>
            '<div>' +
            l.qty +
            ' × ' +
            esc(lineName(l)) +
            ' · ' +
            money(l.qty * lineOf(l).price) +
            '</div>'
        )
        .join('') +
      summary() +
      '<label><input type="radio" name="mode" value="COD" checked> Cash on delivery</label>' +
      (gateway === 'disabled'
        ? ''
        : '<label><input type="radio" name="mode" value="RAZORPAY"> Razorpay · UPI / Cards / Netbanking ' +
          (gateway === 'live' ? '' : gateway === 'mock' ? '(Mock · no charge)' : '(Test mode)') +
          '</label>' +
          advanceOption()) +
      '<button class="lg-primary" id="place-order">Place COD order</button></form>'
  );
}
// Mirrors the server rule; the server recomputes the amount and has the final say.
function advanceOption() {
  if (!store.advancePaymentEnabled) return '';
  const sum = subtotal(),
    total = sum + (sum >= store.freeDeliveryThreshold ? 0 : zoneFee(pin)),
    advance = Math.ceil((total * (store.advancePercent ?? 50)) / 100);
  if (total < (store.advanceMinOrder ?? 0) || advance >= total) return '';
  return (
    '<label><input type="radio" name="mode" value="ADVANCE"> Pay ' +
    (store.advancePercent ?? 50) +
    '% advance online (about ' +
    money(advance) +
    '), rest on delivery</label>'
  );
}
const paymentLine = (o) =>
  o.paymentPlan === 'advance'
    ? '<p>' +
      (o.paymentStatus === 'pending' ? 'Advance due online · ' : 'Advance paid · ') +
      money(o.advanceAmount) +
      ' · Balance due · ' +
      money(
        o.paymentStatus === 'advance_paid' || o.paymentStatus === 'pending' ? o.balanceDue : 0
      ) +
      '</p>'
    : '';
async function orders() {
  const rows = (await api('orders')).reverse();
  const pending = JSON.parse(sessionStorage.getItem('lg-pending') || 'null');
  if (pending && rows.some((o) => o.requestKey === pending.requestKey)) {
    sessionStorage.removeItem('lg-pending');
    bag = [];
    count();
  }
  show(
    '<div class="lg-row"><h2>My orders</h2>' +
      button('Sign out', 'logout') +
      '</div>' +
      (rows
        .map(
          (o) =>
            '<div class="lg-summary"><b>' +
            esc(o.orderNumber) +
            ' · ' +
            money(o.total) +
            '</b><p>' +
            esc(o.deliveryDate) +
            ' · ' +
            esc(o.deliverySlot) +
            '</p>' +
            button('Track · ' + title(o.orderStatus), 'track:' + o._id) +
            '</div>'
        )
        .join('') || '<p>No orders yet.</p>')
  );
}
function track(o) {
  show(
    '<small>' +
      esc(o.orderNumber) +
      '</small><h2>' +
      title(o.orderStatus) +
      '</h2><p>' +
      esc(o.deliveryDate) +
      ' · ' +
      esc(o.deliverySlot) +
      '</p><p>' +
      formatAddress(o.deliveryAddress) +
      '</p><ol class="lg-track">' +
      (o.orderStatus === 'cancelled' ? o.statusHistory.map((h) => h.status) : stages)
        .map((s) => {
          const h = o.statusHistory.find((v) => v.status === s);
          return (
            '<li class="' +
            (h ? 'lg-done' : '') +
            '">' +
            title(s) +
            (h
              ? ' · ' + new Date(h.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
              : '') +
            '</li>'
          );
        })
        .join('') +
      '</ol>' +
      lines(o) +
      '<b>' +
      money(o.total) +
      ' · ' +
      o.paymentMode +
      ' · ' +
      o.paymentStatus.replace('_', ' ') +
      '</b>' +
      paymentLine(o) +
      courier(o) +
      (o.riderName && o.orderStatus === 'out_for_delivery'
        ? '<p>Delivery partner · ' +
          esc(o.riderName) +
          (o.riderPhone ? ' · ' + esc(o.riderPhone) : '') +
          '</p>'
        : '') +
      (o.failedPaymentId && o.paymentStatus === 'pending' && o.orderStatus === 'placed'
        ? '<p class="lg-warn" role="alert">Your last payment attempt did not complete. You can retry the payment below.</p>'
        : '') +
      (o.paymentMode === 'RAZORPAY' && o.orderStatus === 'placed' && gateway !== 'disabled'
        ? button('Continue payment', 'pay:' + o._id, 'lg-primary')
        : '') +
      support('Help with order ' + o.orderNumber) +
      button('All orders', 'orders')
  );
  if (!['cancelled', 'delivered'].includes(o.orderStatus))
    watch = setInterval(async () => {
      try {
        const next = await api('orders/' + o._id + '/track');
        if (drawer.open && panel.querySelector('.lg-track') && next.updatedAt !== o.updatedAt)
          track(next);
      } catch (e) {
        message.textContent = e.message;
      }
    }, 12000);
}
async function submit(f) {
  if (f.id === 'identity') return afterLogin(await authenticate(f, signup, 'customer'));
  const b = formData(f);
  pin = b.pin;
  date = b.date;
  slot = b.slot;
  if (!store.pincodes.includes(pin)) throw Error('This PIN is outside our delivery area.');
  const start = Date.parse(
    date +
      'T' +
      ['06', '09', '13', '17'][
        ['Morning', 'Midday', 'Afternoon', 'Evening'].indexOf(slot.split(' ')[0])
      ] +
      ':00:00+05:30'
  );
  const hours =
    f.id === 'detail'
      ? selected.leadTimeHours
      : Math.max(...bag.map((l) => itemOf(l).leadTimeHours));
  if (!(start >= Date.now() + hours * 3600000))
    throw Error('Please allow ' + hours + ' hours before the slot begins.');
  if ((store.blockedDates || []).includes(date))
    throw Error('We are not delivering on ' + date + '. Choose another date.');
  const nowIst = new Date(Date.now() + 19800000).toISOString();
  if (
    store.sameDayCutoff &&
    date === nowIst.slice(0, 10) &&
    nowIst.slice(11, 16) >= store.sameDayCutoff
  )
    throw Error('Same-day orders close at ' + store.sameDayCutoff + ' IST. Choose a later date.');
  if (f.id === 'detail') return add(selected, b.note, b.variant || undefined);
  const payload = {
    items: bag.map((l) => ({
      productId: itemOf(l)._id,
      ...(l.sku ? { variantSku: l.sku } : {}),
      qty: l.qty,
      price: lineOf(l).price,
      customNote: l.customNote,
    })),
    deliveryAddress: {
      ...(b.lat || b.lng ? { lat: b.lat ? +b.lat : null, lng: b.lng ? +b.lng : null } : {}),
      line1: b.line1,
      area: b.area,
      city: b.city,
      landmark: b.landmark,
      pincode: pin,
    },
    deliveryDate: date,
    deliverySlot: slot,
    paymentMode: b.mode === 'ADVANCE' ? 'RAZORPAY' : b.mode,
    ...(b.mode === 'ADVANCE' ? { paymentPlan: 'advance' } : {}),
    saveAddress: !!b.save,
  };
  const pending = JSON.parse(sessionStorage.getItem('lg-pending') || 'null');
  if (pending && JSON.stringify(pending.payload) !== JSON.stringify(payload))
    throw Error('Check My orders before changing a pending checkout.');
  const requestKey = pending?.requestKey || crypto.randomUUID();
  sessionStorage.setItem('lg-pending', JSON.stringify({ payload, requestKey }));
  const order = await api('orders', { ...payload, requestKey }).catch((e) => {
    if (e.definite) sessionStorage.removeItem('lg-pending');
    throw e;
  });
  sessionStorage.removeItem('lg-pending');
  bag = [];
  count();
  track(order);
  if (order.paymentMode === 'RAZORPAY' && order.orderStatus === 'placed') await pay(order._id);
}
async function pay(orderId) {
  clearInterval(watch);
  const path = 'payments/razorpay/';
  const data = await api(path + 'create-order', { orderId });
  let result = data;
  if (data.mode === 'mock') {
    if (
      !confirm(
        'Mock payment · no money will be charged. Simulate payment of ' +
          money(data.amount / 100) +
          '?'
      )
    )
      return;
  } else {
    if (!window.Razorpay)
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.onload = resolve;
        script.onerror = () => reject(Error('Could not load Razorpay. Retry from My orders.'));
        document.head.append(script);
      });
    drawer.close();
    const dismissal = new AbortController();
    try {
      result = await new Promise((resolve) => {
        const checkout = new window.Razorpay({
          key: data.key,
          amount: data.amount,
          currency: data.currency,
          order_id: data.razorpay_order_id,
          name: 'Lavish Garlands',
          handler: resolve,
          modal: { ondismiss: () => resolve(null) },
        });
        if (mobile)
          document.addEventListener(
            'dismiss-payment',
            () => {
              checkout.close();
              resolve(null);
            },
            { signal: dismissal.signal }
          );
        checkout.open();
      });
    } finally {
      dismissal.abort();
      if (!drawer.open) drawer.showModal();
    }
  }
  if (!result) return track(await api('orders/' + orderId + '/track'));
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = result;
  track(
    await api(path + 'verify', {
      orderId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    })
  );
}
async function run(fn) {
  if (busy) return;
  busy = true;
  message.textContent = '';
  try {
    await fn();
  } catch (e) {
    if (!drawer.open) show('<h2>Store update</h2>');
    message.textContent = e.message;
  } finally {
    busy = false;
  }
}
document.addEventListener('click', (e) => {
  const action = e.target.closest('[data-do]')?.dataset.do;
  if (!action) return;
  run(async () => {
    const [op, id] = action.split(':');
    if (op === 'filter') {
      category = action.slice(7);
      render();
    }
    if (op === 'item') detail(products.find((p) => p.slug === id));
    if (op === 'add') add(products.find((p) => p.slug === id));
    if (op === 'close') drawer.close();
    if (op === 'checkout') await authorized(checkout);
    if (op === 'switch') {
      signup = !signup;
      identity();
    }
    if (op === 'orders') await authorized(orders);
    if (op === 'logout') {
      sessionStorage.removeItem(key);
      sessionStorage.removeItem('lg-pending');
      pin = '';
      date = '';
      slot = '';
      bag = [];
      count();
      drawer.close();
    }
    if (op === 'track') track(await api('orders/' + id + '/track'));
    if (op === 'pay') await pay(id);
    if (['less', 'more'].includes(op)) {
      if (op === 'more') ensureAvailable(itemOf(bag[id]));
      bag[id].qty = Math.min(99, bag[id].qty + (op === 'more' ? 1 : -1));
      bag = bag.filter((l) => l.qty);
      count();
      cart();
    }
  });
});
panel.addEventListener('submit', (e) => {
  e.preventDefault();
  run(() => submit(e.target));
});
panel.addEventListener('input', (e) => {
  if (e.target.name === 'mode')
    el('#place-order').textContent =
      e.target.value === 'COD'
        ? 'Place COD order'
        : e.target.value === 'ADVANCE'
          ? 'Pay advance with Razorpay'
          : 'Pay with Razorpay';
  if (e.target.name === 'pin') {
    const v = e.target.value;
    el('#pin-result').textContent =
      v.length === 6
        ? store.pincodes.includes(v)
          ? 'Delivery available · ' + money(zoneFee(v))
          : 'Outside our delivery area'
        : '';
  }
});
drawer.onclose = () => clearInterval(watch);
el('#close-drawer').onclick = () => drawer.close();
export function openProfile() {
  return run(() =>
    authorized((user) =>
      show(
        '<h2>My account</h2><p><b>' +
          esc(user.name) +
          '</b><br>' +
          esc(user.phone) +
          '<br>' +
          esc(user.email) +
          '</p><h3>Saved addresses</h3>' +
          (user.addresses
            .map((a) => '<p>' + esc(a.label) + ' · ' + formatAddress(a) + '</p>')
            .join('') || '<p>Save a delivery address during checkout.</p>') +
          button('My orders', 'orders') +
          button('Sign out', 'logout') +
          support('I need help with my account.')
      )
    )
  );
}
api('catalog.json')
  .catch(async (error) => {
    if (mobile !== 'customer') throw error;
    const catalog = await (await fetch('/api/v1/catalog.json')).json();
    return { ...catalog, online: false };
  })
  .then((data) => {
    online = data.online;
    gateway = data.paymentMode || 'disabled';
    store = data.settings;
    if (mobile && !online) el('#app-notice').hidden = false;
    products = data.products.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
    el('#find-flower').oninput = render;
    el('#account').onclick = () => run(() => authorized(orders));
    el('#shop-bag').onclick = cart;
    count();
    render();
    if (mobile)
      document.querySelectorAll('#mobile-tabs button').forEach((b) => (b.disabled = false));
  })
  .catch(() => {
    grid.textContent = 'Please contact our florist for today’s collection.';
  });
