import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { chromium } from '@playwright/test';
import { database } from '../backend/db.js';
import { appFor, localWeb } from '../backend/server.js';
import { seed } from '../backend/seed.js';
const db = await database('memory');
const admin = await seed(db, true);
const port = Number(process.env.OPS_TEST_PORT || 4483);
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
  await page.goto(origin + '/admin');
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click();
  const field = (k) => page.locator('#ops-dialog [name="' + k + '"]');
  const fill = (k, v) => field(k).fill(v);
  const closed = () => page.locator('#ops-dialog').waitFor({ state: 'hidden' });
  const viewports = [
    [1280, 800],
    [768, 1024],
    [360, 800],
  ];
  async function measure(section) {
    for (const [width, height] of viewports) {
      await page.setViewportSize({ width, height });
      const delta = await page.evaluate(() => {
        const d = globalThis.document;
        const modal = d.querySelector('dialog[open]');
        return Math.max(
          d.documentElement.scrollWidth - globalThis.innerWidth,
          modal ? modal.scrollWidth - modal.clientWidth : 0
        );
      });
      assert.equal(delta, 0, section + ' width ' + width);
      if (section === 'dashboard')
        assert.equal(await page.locator('#nav button:visible').count(), width < 900 ? 5 : 7);
    }
    console.log(section, '1280x800, 768x1024, 360x800: 0px overflow');
  }
  await measure('login');
  await page.fill('[name=phone]', admin.phone);
  await page.fill('[name=password]', admin.password);
  await click('Sign in');
  await page.locator('.lg-kpi').waitFor();
  await measure('dashboard');
  await click('+ New WhatsApp Order');
  await field('customerPhone').waitFor();
  await measure('manual order');
  await fill('customerPhone', '9000000047');
  await fill('customerName', '=SUM(1)');
  await fill('line1', 'Temple Road');
  await fill('area', 'Ghatkesar');
  await fill('pincode', '501301');
  await fill('customNotes', 'Gold ribbon');
  await click('+ Add item');
  await page.locator('#ops-lines select').last().selectOption({ index: 1 });
  await click('Create order');
  await closed();
  await page.getByText('Gold ribbon', { exact: true }).waitFor();
  await measure('orders');
  assert.match(
    await page.getByRole('link', { name: 'Send WhatsApp Update' }).getAttribute('href'),
    /^https:\/\/wa\.me\/919000000047\?text=/
  );
  await click('Mark paid');
  await click('Save payment');
  await page.getByText('Paid', { exact: true }).waitFor();
  const download = page.waitForEvent('download');
  await click('Export CSV');
  const stream = await (await download).createReadStream();
  let csv = '';
  for await (const chunk of stream) csv += chunk;
  assert.ok(csv.includes("'=SUM(1)"));
  await page.evaluate(() => {
    globalThis.print = () => {
      globalThis.slip = globalThis.document.querySelector('#order-slip').textContent;
    };
  });
  await click('Print Slip');
  assert.match(await page.evaluate(() => globalThis.slip), /Gold ribbon/);
  await click('Products');
  await page.getByRole('button', { name: 'Adjust stock' }).first().waitFor();
  await measure('products');
  await click('Adjust stock');
  await fill('stockQty', '2');
  await click('Save stock');
  await page.getByText('Low Stock · 2', { exact: true }).first().waitFor();
  await click('Inventory');
  await click('+ Add Stock');
  await fill('qty', '10');
  await click('Save movement');
  await closed();
  await page.getByText('10 bunches', { exact: true }).first().waitFor();
  await click('- Log Usage/Wastage');
  await field('type').selectOption('wastage');
  await fill('qty', '2');
  await click('Save movement');
  await page.getByText('8 bunches', { exact: true }).first().waitFor();
  await measure('inventory');
  await click('Vendors');
  await click('+ Add Vendor');
  await fill('name', 'Morning Flowers');
  await fill('category', 'Jasmine');
  await fill('phone', '9000000077');
  await click('Save vendor');
  await click('+ Log Purchase');
  await fill('itemsSummary', 'Fresh jasmine');
  await fill('totalAmount', '750');
  await click('Save purchase');
  await click('Record Payment');
  await fill('amount', '350');
  await click('Save payment');
  await page.getByText('₹400', { exact: true }).first().waitFor();
  await measure('vendor purchases');
  await click('All vendors');
  await page.getByText('Morning Flowers', { exact: true }).waitFor();
  await measure('vendors');
  await click('Customers');
  await click('Order history');
  await page.getByText('Gold ribbon', { exact: true }).waitFor();
  await measure('customer history');
  await click('Settings');
  await page.locator('#settings').waitFor();
  await measure('settings');
  await click('Dashboard');
  await page.getByText('₹400', { exact: true }).waitFor();
  await measure('populated dashboard');
  assert.deepEqual(errors, []);
  console.log('Admin operations passed, zero console errors');
} finally {
  await browser?.close();
  server.close();
  await db.close();
}
