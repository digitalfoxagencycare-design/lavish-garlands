import { cpSync, readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
const role = process.argv[2];
if (!['admin', 'customer'].includes(role)) throw Error('Specify admin or customer');
const shared = fileURLToPath(new URL('.', import.meta.url));
const project = join(shared, role + '-android');
const root = resolve(shared, '..');
const source = join(root, 'dist');
const output = join(project, 'www');
const admin = role === 'admin';
const read = (p) => readFileSync(p, 'utf8');
const env = join(project, '.env.production');
const api =
  process.env.VITE_API_URL || parseEnv(read(existsSync(env) ? env : env + '.example')).VITE_API_URL;
if (!/^https:\/\/(?:lavishgarlands\.com|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.run\.app)\/api\/v1$/.test(api))
  throw Error('Expected an HTTPS Lavish or Cloud Run /api/v1 endpoint');
if (existsSync(output)) rmSync(output, { recursive: true });
mkdirSync(output, { recursive: true });
for (const path of admin
  ? ['css/commerce.css', 'js/admin.js', 'js/operations.js', 'js/client.js', 'images', 'favicon.png']
  : [
      'css',
      'images',
      'api/v1/catalog.json',
      'favicon.png',
      'favicon.ico',
      'apple-touch-icon.png',
    ]) {
  cpSync(join(source, path), join(output, path), { recursive: true });
}
if (!admin) {
  cpSync(join(source, 'js'), join(output, 'js'), {
    recursive: true,
    filter: (p) => !p.endsWith('admin.js') && !p.endsWith('operations.js'),
  });
}
const tabs = [
  ['Shop', 'M3 10 12 3l9 7v11h-6v-7H9v7H3Z'],
  ['Cart', 'M3 7h18l-1 14H4L3 7Zm5 2V6a4 4 0 0 1 8 0v3'],
  ['My Orders', 'M5 5h14v16H5zM9 3h6v4H9zM9 12h6m-6 4h4'],
  ['Account', 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 8 0 0 1 16 0'],
]
  .map(
    ([label, path], i) =>
      '<button disabled type="button" data-tab="' +
      i +
      '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
      path +
      '"/></svg>' +
      label +
      (i === 1 ? '<span id="mobile-count" hidden></span>' : '') +
      '</button>'
  )
  .join('');
let html = read(join(source, admin ? 'admin.html' : 'index.html'))
  // mobile.js imports the controller. Avoid duplicate listeners when the web URL is versioned.
  .replace(/<script type="module" src="\/js\/(?:admin|shop)\.js(?:\?[^"]*)?"><\/script>/g, '')
  .replace('<html lang="en">', '<html lang="en" data-app="' + role + '">')
  .replace('initial-scale=1', 'initial-scale=1,viewport-fit=cover')
  .replace(
    '</head>',
    '<meta name="lavish-api" content="' +
      api +
      '"><link rel="stylesheet" href="/mobile.css"><script src="/launch.js"></script></head>'
  )
  .replace('</body>', '<script type="module" src="/mobile.js"></script></body>');
if (!admin)
  html = html
    .replace(/<link rel="preload" href="\/api\/v1\/catalog.json"[^>]+>/, '')
    .replace(/<a class="lg-admin-link".*?<\/a>/, '')
    .replace(
      /href="\/(privacy-policy|terms-and-conditions|shipping-policy|refund-policy|about|contact)"/g,
      'href="https://lavishgarlands.com/$1"'
    )
    .replace(
      '<section id="shop" class="lg">',
      '<section id="shop" class="lg"><p id="app-notice" hidden>Offline catalogue · WhatsApp enquiries only. <a href="/">Reconnect</a></p>'
    )
    .replace(
      '</body>',
      '<div id="mobile-tabs" role="navigation" aria-label="Main">' + tabs + '</div></body>'
    );
else
  html = html
    .replace('href="/"', 'href="/admin"')
    .replace('<b>Store admin</b>', '<b>Lavish Admin</b>')
    .replace(/<title>.*?<\/title>/, '<title>Lavish Admin</title>');
writeFileSync(join(output, 'index.html'), html);
for (const file of ['mobile.js', 'mobile.css', 'launch.js'])
  cpSync(join(shared, file), join(output, file));
const config = JSON.parse(read(join(project, 'capacitor.config.json')));
const main = join(project, 'android/app/src/main');
const manifest = read(join(main, 'AndroidManifest.xml'));
if (
  !manifest.includes('android:resizeableActivity="true"') ||
  !manifest.includes('<supports-screens') ||
  !read(join(main, 'res/values/strings.xml')).includes('>' + config.appName + '<') ||
  !read(join(project, 'android/app/build.gradle')).includes('applicationId "' + config.appId + '"')
)
  throw Error('Native identity mismatch');
console.log(config.appName, config.appId, admin ? '/admin' : '/', api);
const sharp = createRequire(join(root, 'backend/package.json'))('sharp');
const mark = await sharp(join(source, 'images/lavish-logo.webp'))
  .extract({ left: 0, top: 0, width: 141, height: 144 })
  .png()
  .toBuffer();
const background = admin ? '#113d37' : '#640f29';
for (const [density, scale] of Object.entries({
  mdpi: 1,
  hdpi: 1.5,
  xhdpi: 2,
  xxhdpi: 3,
  xxxhdpi: 4,
})) {
  const dir = join(main, 'res/mipmap-' + density);
  mkdirSync(dir, { recursive: true });
  const make = async (size, fg, bg) =>
    sharp({ create: { width: size, height: size, channels: 4, background: bg } })
      .composite([
        {
          input: await sharp(mark)
            .resize(fg, fg, { fit: 'contain', background: '#0000' })
            .png()
            .toBuffer(),
        },
      ])
      .png()
      .toBuffer();
  const icon = await make(48 * scale, Math.round(36 * scale), background);
  writeFileSync(join(dir, 'ic_launcher.png'), icon);
  writeFileSync(
    join(dir, 'ic_launcher_foreground.png'),
    await make(108 * scale, 54 * scale, '#0000')
  );
  writeFileSync(
    join(dir, 'ic_launcher_round.png'),
    await sharp(icon)
      .composite([
        {
          input: Buffer.from(
            '<svg width="' +
              48 * scale +
              '" height="' +
              48 * scale +
              '" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><circle cx="24" cy="24" r="24"/></svg>'
          ),
          blend: 'dest-in',
        },
      ])
      .png()
      .toBuffer()
  );
}
