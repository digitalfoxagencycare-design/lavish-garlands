import { once } from 'node:events';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { appFor } from '../backend/server.js';
import { seed } from '../backend/seed.js';
import { database } from '../backend/db.js';

const db = await database('memory');
const admin = await seed(db, true);
const server = appFor(db, {
  secret: randomBytes(40).toString('hex'),
  sandbox: true,
  env: {},
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const target = 'http://127.0.0.1:' + server.address().port;
const errors = [];
let browser;
try {
  browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' });
  for (const role of ['customer', 'admin']) {
    const src = 'apps/' + role + '-android/android/app/src/main/assets';
    const root = join(src, 'public');
    // A previous Capacitor copy can pass navigation tests with stale order logic.
    const controllers = role === 'admin' ? ['js/admin.js', 'js/operations.js'] : ['js/shop.js'];
    for (const file of [...controllers, 'js/client.js', 'css/commerce.css']) {
      assert.ok(
        readFileSync(join(root, file)).equals(readFileSync(join('dist', file))),
        role + ' has stale ' + file + '. Run npm run sync in apps/' + role + '-android.'
      );
    }
    assert.ok(
      JSON.parse(readFileSync(join(src, 'capacitor.plugins.json'))).some(
        (p) => p.pkg === '@capacitor/app'
      )
    );
    assert.ok(!existsSync(join(root, role === 'admin' ? 'js/shop.js' : 'js/admin.js')));
    const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
    page.setDefaultTimeout(12000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.addInitScript(() => {
      globalThis.Capacitor = {
        Plugins: {
          App: {
            addListener: (name, listener) => {
              globalThis[name] = listener;
            },
            exitApp: () => {
              globalThis.didExit = true;
            },
          },
        },
      };
    });
    await page.route('**/*', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin === 'https://localhost') {
        const path = join(root, url.pathname === '/' ? 'index.html' : url.pathname);
        return route.fulfill({ path });
      }
      if (url.origin === 'https://lavishgarlands.com' && url.pathname.startsWith('/api/v1/')) {
        const headers = await req.allHeaders();
        delete headers.host;
        const response = await page.request.fetch(target + url.pathname + url.search, {
          method: req.method(),
          headers: { ...headers, origin: 'https://localhost' },
          data: req.postDataBuffer() || undefined,
        });
        return route.fulfill({ response });
      }
      return route.abort();
    });
    await page.goto('https://localhost/');
    const press = (name) => page.getByRole('button', { name, exact: true }).first().click();
    const fill = (k, v) =>
      page.locator('#drawer [name="' + k + '"], #workspace [name="' + k + '"]').fill(v);
    const back = () => page.evaluate(() => globalThis.backButton());
    await page.waitForFunction(() => typeof globalThis.backButton === 'function');
    if (role === 'customer') {
      assert.equal(new URL(page.url()).pathname, '/');
      await press('Shop');
      await press('Cart');
      await page.getByText('Your bag is empty.').waitFor();
      await back();
      await page.locator('#drawer').waitFor({ state: 'hidden' });
      await press('Account');
      await press('Create an account');
      await fill('name', 'Mobile Buyer');
      await fill('phone', '9000000082');
      await fill('password', randomBytes(16).toString('hex'));
      await press('Create account');
      await page.getByText('My account', { exact: true }).waitFor();
      assert.match(
        await page.locator('#drawer a').first().getAttribute('href'),
        /^https:\/\/wa\.me\//
      );
      await back();
      await press('My Orders');
      await page.getByText('No orders yet.').waitFor();
      await back();
    } else {
      assert.equal(new URL(page.url()).pathname, '/admin');
      await fill('phone', admin.phone);
      await fill('password', admin.password);
      await press('Sign in');
      await page.locator('.lg-kpi').waitFor();
      await press('+ New WhatsApp Order');
      await page.locator('#ops-dialog[open]').waitFor();
      await back();
      await page.locator('#ops-dialog').waitFor({ state: 'hidden' });
      await press('Products');
      await press('Inventory');
      await press('+ Add Stock');
      await page.locator('#ops-dialog input[name=qty]').fill('6');
      await press('Save movement');
      await page.getByText('6 bunches', { exact: true }).first().waitFor();
      await press('Vendors');
      await page.getByText('Total payable', { exact: false }).waitFor();
      await page.locator('#nav [data-do=Products]').click();
      await press('Add product');
      await page.locator('input[name=camera][capture=environment]').waitFor();
      await fill('name', 'Mobile test');
      await fill('description', 'House flowers');
      await fill('price', '300');
      await fill('mrp', '350');
      await page.setInputFiles('input[name=camera]', 'dist/images/4b413844dfec63.webp');
      await press('Save product');
      await page.getByText('Mobile test', { exact: true }).waitFor();
      await back();
      await page.locator('.lg-kpi').waitFor();
    }
    for (const [width, height] of [
      [360, 800],
      [768, 1024],
      [800, 360],
      [800, 1280],
      [1280, 800],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(120);
      assert.ok(
        await page.evaluate(
          () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth + 1
        ),
        role + ' overflow at ' + width
      );
    }
    await page.evaluate(() => globalThis.scrollTo(0, 0));
    await back();
    assert.equal(await page.evaluate(() => globalThis.didExit), true);
    await page.close();
    console.log(
      role,
      'synced bundle · navigation, simulated Android back and four viewports passed'
    );
  }
  assert.deepEqual(errors, []);
  console.log('No mobile console errors');
} finally {
  await browser?.close();
  server.close();
  await db.close();
}
