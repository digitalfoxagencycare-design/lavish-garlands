const admin = document.documentElement.dataset.app === 'admin';
const controller = await import(admin ? '/js/admin.js' : '/js/shop.js');
const drawer = document.querySelector('#drawer');
if (!admin) {
  const tabs = document.querySelector('#mobile-tabs');
  const select = (i) =>
    tabs
      .querySelectorAll('button')
      .forEach((b, n) => b.setAttribute('aria-current', n === i ? 'page' : 'false'));
  select(0);
  const bag = document.querySelector('#shop-bag');
  const badge = document.querySelector('#mobile-count');
  const count = () => {
    const n = Number(bag.textContent.match(/\d+/)?.[0] || 0);
    badge.textContent = String(n);
    badge.hidden = !n;
  };
  new MutationObserver(count).observe(bag, { childList: true, characterData: true, subtree: true });
  count();
  tabs.onclick = (e) => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    const i = Number(b.dataset.tab);
    select(i);
    if (i === 0) document.querySelector('#shop').scrollIntoView({ behavior: 'smooth' });
    if (i === 1) bag.click();
    if (i === 2) document.querySelector('#account').click();
    if (i === 3) controller.openProfile();
  };
  drawer.addEventListener('close', () => select(0));
}
function back() {
  const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
  if (dialog) {
    dialog.close();
    return;
  }
  const payment = document.querySelector('.razorpay-container');
  if (payment?.getClientRects().length) {
    document.dispatchEvent(new Event('dismiss-payment'));
    return;
  }
  if (admin && controller.backFromAdmin()) return;
  if (window.scrollY > 80) {
    window.scrollTo(0, 0);
    return;
  }
  window.Capacitor?.Plugins?.App?.exitApp();
}
window.Capacitor?.Plugins?.App?.addListener('backButton', back);
