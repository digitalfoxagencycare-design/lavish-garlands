// Public order tracking: order number + checkout phone, no sign-in.
const endpoint = document.querySelector('meta[name="lavish-api"]')?.content || '/api/v1';
const form = document.getElementById('track-form');
const out = document.getElementById('track-result');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const title = (s) =>
  String(s)
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
const when = (d) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
const stages = ['placed', 'confirmed', 'crafting', 'out_for_delivery', 'delivered'];
const names = { crafting: 'Preparing', placed: 'Order placed' };
const safeUrl = (u) => (typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : '');

function render(o) {
  const flow = o.orderStatus === 'cancelled' ? o.statusHistory.map((h) => h.status) : stages;
  const link = safeUrl(o.courierTrackingUrl);
  out.innerHTML =
    '<h2>' +
    esc(o.orderNumber) +
    ' · ' +
    esc(names[o.orderStatus] || title(o.orderStatus)) +
    '</h2><p>' +
    esc(o.deliveryDate) +
    ' · ' +
    esc(o.deliverySlot) +
    ' · ' +
    esc(o.area) +
    ' ' +
    esc(o.pincode) +
    '</p><ol class="track-steps">' +
    flow
      .map((s) => {
        const h = o.statusHistory.find((x) => x.status === s);
        return (
          '<li' +
          (h ? ' class="done"' : '') +
          '>' +
          esc(names[s] || title(s)) +
          (h ? ' <small>' + esc(when(h.at)) + '</small>' : '') +
          '</li>'
        );
      })
      .join('') +
    '</ol><p>' +
    o.items
      .map((i) => esc(i.qty + ' × ' + i.name + (i.variantLabel ? ' (' + i.variantLabel + ')' : '')))
      .join('<br>') +
    '</p><p><strong>₹' +
    Number(o.total).toLocaleString('en-IN') +
    '</strong> · ' +
    (o.paymentMode === 'COD' ? 'Cash on delivery' : 'Online') +
    ' · ' +
    esc(title(o.paymentStatus)) +
    '</p>' +
    (o.paymentPlan === 'advance'
      ? '<p>' +
        (o.paymentStatus === 'pending' ? 'Advance due online · ₹' : 'Advance paid · ₹') +
        Number(o.advanceAmount).toLocaleString('en-IN') +
        ' · Balance due · ₹' +
        Number(
          o.paymentStatus === 'paid' || o.paymentStatus === 'refunded' ? 0 : o.balanceDue
        ).toLocaleString('en-IN') +
        '</p>'
      : '') +
    (o.paymentRetry
      ? '<p role="alert">Your last online payment did not complete. Sign in on the store and open My orders to retry.</p>'
      : '') +
    (o.riderName
      ? '<p>Delivery partner · ' +
        esc(o.riderName) +
        (o.riderPhone
          ? ' · <a href="tel:+91' + esc(o.riderPhone) + '">' + esc(o.riderPhone) + '</a>'
          : '') +
        '</p>'
      : '') +
    (o.courierStatus ? '<p>Courier · ' + esc(title(o.courierStatus)) + '</p>' : '') +
    (link
      ? '<p><a href="' +
        esc(link) +
        '" target="_blank" rel="noopener noreferrer">Live courier tracking ↗</a></p>'
      : '');
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = new FormData(form);
  const query = new URLSearchParams({
    order: String(data.get('order')).trim(),
    phone: String(data.get('phone')).trim(),
  });
  out.textContent = 'Checking…';
  try {
    const res = await fetch(endpoint + '/track?' + query, {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    const body = await res.json().catch(() => ({ error: 'Tracking is temporarily unavailable' }));
    if (!res.ok) throw Error(body.error || 'Tracking is temporarily unavailable');
    render(body);
  } catch (err) {
    out.textContent = err.message;
  }
});
const preset = new URLSearchParams(location.search).get('order');
if (preset) form.elements.order.value = preset;
