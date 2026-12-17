export const el = (s) => document.querySelector(s);
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
export const money = (n) => '₹' + Number(n).toLocaleString('en-IN');
export const stages = ['placed', 'confirmed', 'crafting', 'out_for_delivery', 'delivered'];
export const title = (s) => s.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
export const options = (arr, v) =>
  arr.map((s) => '<option ' + (v === s ? 'selected' : '') + '>' + esc(s) + '</option>').join('');
export const input = (name, label, value = '', attrs = 'required') =>
  '<label>' +
  label +
  '<input name="' +
  name +
  '" value="' +
  esc(value) +
  '" ' +
  attrs +
  '></label>';
export const button = (label, action, cls = '') =>
  '<button type="button" class="' +
  cls +
  '" data-do="' +
  esc(action) +
  '">' +
  esc(label) +
  '</button>';
export const formData = (f) => Object.fromEntries(new FormData(f));
export const mobile = document.documentElement.dataset.app;
const endpoint = document.querySelector('meta[name="lavish-api"]')?.content || '/api/v1';
export function imageUrl(path) {
  return path.startsWith('/api/v1/photos/') ? endpoint + path.slice(7) : path;
}
export const key =
  location.pathname.startsWith('/admin') || location.hostname.startsWith('admin.')
    ? 'lg-admin'
    : 'lg-customer';
export async function api(path, body, method = body ? 'POST' : 'GET') {
  const headers = {},
    token = sessionStorage.getItem(key);
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = body instanceof Blob ? body.type : 'application/json';
  const response = await fetch(endpoint + '/' + path, {
    method,
    headers,
    body: body instanceof Blob ? body : JSON.stringify(body),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  });
  if (response.status === 401) sessionStorage.removeItem(key);
  const result = await response.json().catch(() => ({ error: 'Store temporarily unavailable' }));
  if (!response.ok || result.error)
    throw Object.assign(Error(result.error || 'Unable to complete request'), {
      definite: response.status >= 400 && response.status < 500,
    });
  return result;
}
export function loginForm(signup = false) {
  return (
    '<form id="identity">' +
    (signup ? input('name', 'Name') + input('email', 'Email', '', 'type="email"') : '') +
    input(
      'phone',
      'Mobile number',
      '',
      'required type="tel" autocomplete="username" pattern="[6-9][0-9]{9}"'
    ) +
    input(
      'password',
      'Password',
      '',
      'required type="password" minlength="10" autocomplete="' +
        (signup ? 'new-password' : 'current-password') +
        '"'
    ) +
    '<button class="lg-primary">' +
    (signup ? 'Create account' : 'Sign in') +
    '</button></form>'
  );
}
export async function authenticate(form, signup, role) {
  const result = await api('auth/' + (signup ? 'signup' : 'login'), formData(form));
  if (result.user.role !== role) throw Error('Please use your ' + role + ' account.');
  sessionStorage.setItem(key, result.token);
  return result.user;
}
export const formatAddress = (a) =>
  [a.line1, a.landmark, a.area, a.city, a.pincode].filter(Boolean).map(esc).join(', ');
export const lines = (o) =>
  o.items
    .map(
      (i) =>
        '<p>' +
        i.qty +
        ' × ' +
        esc(i.name) +
        (i.variantLabel ? ' (' + esc(i.variantLabel) + ')' : '') +
        ' · ' +
        money(i.price * i.qty) +
        (i.customNote ? '<br><i>' + esc(i.customNote) + '</i>' : '') +
        '</p>'
    )
    .join('');

export function courier(o) {
  if (!o.courierTrackingId) return '';
  const url = o.courierTrackingUrl;
  return (
    '<section class="lg-ride"><b>' +
    esc(title(o.courierPartner)) +
    ' · ' +
    esc(title(o.courierStatus || 'booked')) +
    '</b><p>' +
    esc(o.courierTrackingId) +
    '</p>' +
    (o.courierMode === 'sandbox' ? '<small>Test ride · no real courier</small>' : '') +
    (o.riderName ? '<p>' + esc(o.riderName) + ' ' + esc(o.riderPhone) + '</p>' : '') +
    (url && /^https:\/\//i.test(url)
      ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">Track courier ↗</a>'
      : '') +
    (o.courierHistory || [])
      .map(
        (h) =>
          '<div>' +
          esc(title(h.status)) +
          ' · ' +
          new Date(h.at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) +
          '</div>'
      )
      .join('') +
    '</section>'
  );
}
