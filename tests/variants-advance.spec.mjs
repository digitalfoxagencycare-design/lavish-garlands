// End-to-end: product options and advance payment against the in-memory demo API.
import { test, expect } from '@playwright/test';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { database } from '../backend/db.js';
import { appFor, localWeb } from '../backend/server.js';
import { seed } from '../backend/seed.js';

const port = Number(process.env.VARIANTS_TEST_PORT || 4496);
const origin = 'http://127.0.0.1:' + port;
const deliveryDay = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
let db, server, admin;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  db = await database('memory');
  admin = await seed(db, true);
  const app = localWeb(
    appFor(db, { sandbox: true, env: {}, secret: randomBytes(36).toString('hex'), origin })
  );
  server = app.listen(port, '127.0.0.1');
  await once(server, 'listening');
});

test.afterAll(async () => {
  server?.close();
  await db?.close();
});

test('options and advance payment from admin setup to balance collection', async ({ browser }) => {
  test.setTimeout(120000);
  const context = await browser.newContext({ acceptDownloads: true });
  const errors = [];
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click();
  const fill = (name, value) =>
    page.locator('#drawer [name="' + name + '"], #workspace [name="' + name + '"]').fill(value);

  // Admin: turn on a 40% advance and give one garland two options.
  await page.goto(origin + '/admin');
  await fill('phone', admin.phone);
  await fill('password', admin.password);
  await click('Sign in');
  await click('Settings');
  await page.check('[name=advancePaymentEnabled]');
  await fill('advancePercent', '40');
  await click('Save settings');
  await expect(page.getByText('Settings saved')).toBeVisible();
  await click('Products');
  await page.fill('#product-search', 'Red Rose Lotus');
  await page.getByRole('button', { name: 'Edit' }).first().click();
  await fill(
    'variants',
    '3 ft | 2499 | rrl-3ft\n4 ft | 2999 | RRL-4FT\nPair | 5200 | RRL-PAIR | off'
  );
  await click('Save product');
  await page.fill('#product-search', 'Red Rose Lotus');
  await expect(page.getByText('3 options', { exact: true })).toBeVisible();

  // Storefront: products without options keep Quick add; the optioned one asks for a choice.
  await page.goto(origin + '/');
  await page.fill('#find-flower', 'Baby Pink');
  await expect(page.getByRole('button', { name: '+ Quick add' }).first()).toBeVisible();
  await page.fill('#find-flower', 'Red Rose Lotus');
  const card = page.locator('.lg-card').first();
  await expect(card.getByText('From ₹2,499')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Choose option' })).toBeVisible();
  await card.locator('.lg-detail').click();
  const choices = await page.locator('#drawer select[name=variant] option').allTextContents();
  expect(choices).toEqual(['3 ft · ₹2,499', '4 ft · ₹2,999']);
  await page.selectOption('#drawer select[name=variant]', 'RRL-4FT');
  await fill('pin', '501301');
  await fill('date', deliveryDay);
  await click('Add to bag');
  await expect(page.getByText('Red Rose Lotus Garland · 4 ft')).toBeVisible();
  await expect(page.getByText('Total ₹3,148')).toBeVisible();

  await click('Checkout');
  await click('Create an account');
  await fill('name', 'Advance Buyer');
  await fill('phone', '9000000055');
  await fill('password', randomBytes(16).toString('hex'));
  await click('Create account');
  await fill('line1', 'Temple Street');
  await fill('area', 'Ghatkesar');
  await page.check('input[value=ADVANCE]');
  let prompt = '';
  page.once('dialog', (d) => {
    prompt = d.message();
    d.accept();
  });
  await click('Pay advance with Razorpay');
  await page.locator('#drawer h2').filter({ hasText: 'Confirmed' }).waitFor();
  // 40% of ₹3,148, rounded up: the server's figure, not the browser's.
  expect(prompt).toContain('₹1,260');
  await expect(page.getByText('Advance paid · ₹1,260 · Balance due · ₹1,888')).toBeVisible();
  await expect(page.getByText(/RAZORPAY · advance paid/)).toBeVisible();
  const orderNumber = (await page.locator('#drawer small').first().textContent()).trim();

  // Public tracking shows the split too.
  const track = await context.newPage();
  await track.goto(origin + '/track');
  await track.fill('input[name=order]', orderNumber);
  await track.fill('input[name=phone]', '9000000055');
  await track.getByRole('button', { name: 'Track order' }).click();
  await expect(track.getByText('Advance paid · ₹1,260 · Balance due · ₹1,888')).toBeVisible();
  await expect(track.getByText('1 × Red Rose Lotus Garland (4 ft)')).toBeVisible();

  // Admin: the order drawer, CSV and balance collection.
  await page.goto(origin + '/admin');
  await click('Orders');
  const order = page.locator('.lg-order', { hasText: orderNumber });
  await expect(order.getByText('Advance paid', { exact: true })).toBeVisible();
  await expect(order.getByText('Red Rose Lotus Garland (4 ft) · ₹2,999')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), click('Export CSV')]);
  const csv = await readFile(await download.path(), 'utf8');
  expect(csv).toContain('"Advance paid INR","Balance due INR"');
  expect(csv).toContain('"1260","1888"');
  await order.locator('select[name=method]').selectOption('upi');
  await order.getByRole('button', { name: 'Mark Balance Collected' }).click();
  await expect(page.getByText('Balance collected', { exact: true })).toBeVisible();
  const paid = page.locator('.lg-order', { hasText: orderNumber });
  await expect(paid.getByText('Paid', { exact: true })).toBeVisible();
  await expect(paid.getByText(/Balance collected · ₹1,888 \(UPI\)/)).toBeVisible();
  const [revenue] = await Promise.all([page.waitForEvent('download'), click('Revenue CSV')]);
  expect(await readFile(await revenue.path(), 'utf8')).toContain('"3148","1888","1260","0"');
  expect(errors).toEqual([]);
  await context.close();
});
