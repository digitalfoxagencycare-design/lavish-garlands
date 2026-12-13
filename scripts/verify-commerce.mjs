import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { chromium } from '@playwright/test';
import { database } from '../backend/db.js';
import { appFor, localWeb } from '../backend/server.js';
import { seed } from '../backend/seed.js';
const db = await database('memory');
const admin = await seed(db, true);
const port = Number(process.env.D2C_TEST_PORT || 4477);
const origin = 'http://127.0.0.1:' + port;
const app = localWeb(
  appFor(db, { sandbox: true, env: {}, secret: randomBytes(36).toString('hex'), origin })
);
const server = app.listen(port, '127.0.0.1');
await once(server, 'listening');
let browser;
const errors = [];
try {
  browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' });
  const page = await browser.newPage();
  page.setDefaultTimeout(8500);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  for (const width of [360, 1440]) {
    await page.setViewportSize({ width, height: 870 });
    for (const route of [
      'about',
      'contact',
      'privacy-policy',
      'terms-and-conditions',
      'refund-policy',
      'shipping-policy',
      'admin',
      '',
    ]) {
      const res = await page.goto(origin + '/' + route, { waitUntil: 'networkidle' });
      assert.equal(res.status(), 200);
      assert.ok(
        await page.evaluate(
          () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth
        ),
        route + ' overflow ' + width
      );
    }
    console.log('8 routes, width ' + width + ' OK');
  }
  assert.equal(await (await fetch(origin + '/health')).text(), 'ok');
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click();
  const fill = (name, value) =>
    page.locator('#drawer [name="' + name + '"], #workspace [name="' + name + '"]').fill(value);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.fill('#find-flower', 'Lotus');
  await page.locator('.lg-detail').first().click();
  await fill('pin', '501301');
  await fill('date', new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));
  await fill('note', 'Blush roses');
  await click('Add to bag');
  await click('Checkout');
  await click('Create an account');
  await fill('name', 'Test Buyer');
  await fill('phone', '9000000044');
  await fill('password', randomBytes(16).toString('hex'));
  await click('Create account');
  await fill('line1', 'Station Road');
  await fill('area', 'Ghatkesar');
  await click('Place COD order');
  await page.locator('.lg-track').waitFor();
  await page.goto(origin + '/admin');
  await fill('phone', admin.phone);
  await fill('password', admin.password);
  await click('Sign in');
  await click('Orders');
  await click('Mark Confirmed');
  await click('Mark Crafting');
  await click('Products');
  await click('Add product');
  await fill('name', 'Test jasmine');
  await fill('price', '800');
  await fill('mrp', '900');
  await fill('description', 'Woven by hand');
  await page.setInputFiles('input[type=file]', 'dist/images/4b413844dfec63.webp');
  await click('Save product');
  await page.getByText('Test jasmine', { exact: true }).waitFor();
  await click('Customers');
  await click('Order history');
  await page.getByText('Crafting', { exact: true }).first().waitFor();
  await click('Settings');
  await click('Save settings');
  await page.getByText('Settings saved').waitFor();
  await page.goto(origin + '/');
  await click('My orders');
  await click('Track · Crafting');
  await page.locator('.lg-track').waitFor();
  await page.goto(origin + '/admin');
  await click('Orders');
  await click('Get Courier Quotes');
  await page.getByText('Shiprocket Quick', { exact: true }).first().waitFor();
  await click('Run Test Ride');
  await page.getByText('Test ride · no real courier').waitFor();
  await click('Advance test ride');
  await page.getByText('Demo rider', { exact: true }).waitFor();
  await page.goto(origin + '/');
  await page.fill('#find-flower', 'Lotus');
  await page.locator('.lg-detail').first().click();
  await fill('pin', '501301');
  await fill('date', new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));
  await click('Add to bag');
  await click('Checkout');
  await fill('line1', 'Station Road');
  await fill('area', 'Ghatkesar');
  await page.check('input[value=RAZORPAY]');
  page.once('dialog', (d) => d.accept());
  await click('Pay with Razorpay');
  await page.locator('#drawer h2').filter({ hasText: 'Confirmed' }).waitFor();
  await page.getByText(/RAZORPAY · paid/).waitFor();
  console.log('Sandbox quotes, ride, tracking and mock Razorpay checkout passed');
  assert.deepEqual(errors, []);
  console.log(
    'COD, customer tracking, admin login, order changes, image upload, settings, 0 console errors'
  );
} finally {
  await browser?.close();
  server.close();
  await db.close();
}
