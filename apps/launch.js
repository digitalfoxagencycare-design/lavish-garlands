// Set the admin route before client.js chooses the session storage key.
if (document.documentElement.dataset.app === 'admin') history.replaceState(null, '', '/admin');
const external = window.open.bind(window);
window.open = (url, ...args) => {
  if (typeof url === 'string' && url.startsWith('https://wa.me/')) {
    location.assign(url);
    return null;
  }
  return external(url, ...args);
};
document.addEventListener(
  'click',
  (event) => {
    const link = event.target.closest('a[href]');
    if (link && link.protocol === 'https:' && link.origin !== location.origin) {
      event.preventDefault();
      location.assign(link.href);
    }
  },
  true
);
