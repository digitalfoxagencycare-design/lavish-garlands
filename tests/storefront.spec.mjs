import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'laptop-1366', width: 1366, height: 768 },
  { name: 'desktop-1920', width: 1920, height: 1080 },
];

function attachErrorListeners(page) {
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(`console.error: ${msg.text()}`);
    }
  });
  return errors;
}

test.describe('Lavish Garlands Storefront & Booking', () => {
  for (const vp of VIEWPORTS) {
    test(`renders cleanly with zero overflow and zero JS errors at ${vp.name}`, async ({
      page,
    }) => {
      const errors = attachErrorListeners(page);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const response = await page.goto('/', { waitUntil: 'networkidle' });
      expect(response?.status()).toBe(200);
      await expect(page).toHaveTitle('Lavish Garlands • Hyderabad');

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);

      const brokenImages = await page.evaluate(async () => {
        const imgs = Array.from(document.querySelectorAll('img'));
        return imgs
          .filter((img) => img.complete && img.naturalWidth === 0)
          .map((img) => img.getAttribute('src'));
      });
      expect(brokenImages).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  test('passes automated accessibility checks with zero critical or serious issues', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/', { waitUntil: 'networkidle' });
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();

    const serious = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(serious).toEqual([]);
  });

  test('loads all five hero banners, navigation controls, autoplay and pause', async ({ page }) => {
    const errors = attachErrorListeners(page);
    await page.setViewportSize({ width: 1366, height: 768 });

    const bannerResponses = new Map();
    page.on('response', (res) => {
      if (res.url().includes('/images/')) {
        bannerResponses.set(res.url().split('/').pop(), res.status());
      }
    });

    await page.goto('/', { waitUntil: 'networkidle' });

    const dots = page.locator('#controls .dot');
    await expect(dots).toHaveCount(5);

    const expectedHeadings = ['Two hearts.', 'Petals &', 'Colours of', 'A fresh', 'Blush in'];

    for (let i = 0; i < 5; i += 1) {
      await dots.nth(i).click();
      await expect(page.locator('header article h1')).toContainText(expectedHeadings[i]);
    }

    await page.locator('#nextBtn').click();
    await expect(page.locator('header article h1')).toContainText('Two hearts.');

    await page.locator('#prevBtn').click();
    await expect(page.locator('header article h1')).toContainText('Blush in');

    const pauseBtn = page.locator('#pauseBtn');
    await expect(pauseBtn).toHaveAttribute('aria-label', 'Pause slideshow');
    await pauseBtn.click();
    await expect(pauseBtn).toHaveAttribute('aria-label', 'Play slideshow');
    await pauseBtn.click();
    await expect(pauseBtn).toHaveAttribute('aria-label', 'Pause slideshow');

    for (const banner of [
      'e86f4936fac7c4.jpeg',
      '2c97afada215ed.jpeg',
      '574dbce0836529.jpeg',
      '47347f61cad1d3.jpeg',
      '8742f4b7dbb32d.jpeg',
    ]) {
      expect(bannerResponses.get(banner)).toBe(200);
    }
    expect(errors).toEqual([]);
  });

  test('validates PIN codes, past dates, scheduled IST times, and quote fallback', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/', { waitUntil: 'networkidle' });

    // Invalid PIN should fail constraint validation
    await page.fill('#pin', '123');
    await page.locator('#deliveryForm button[type="submit"]').click();
    await expect(page.locator('#rates')).toHaveText('');
    const pinInvalid = await page.locator('#pin').evaluate((el) => !el.validity.valid);
    expect(pinInvalid).toBe(true);

    // Valid PIN + Scheduled past IST time should be rejected
    await page.fill('#pin', '501301');
    await page.selectOption('#mode', 'Scheduled');
    const pastIso = new Date(Date.now() + 19800000 - 86400000).toISOString().slice(0, 10);
    await page.fill('#arrival', pastIso);
    await page.fill('#arrivalTime', '08:00');
    await page.locator('#deliveryForm button[type="submit"]').click();
    await expect(page.locator('#rates')).toHaveText('');

    // Future scheduled IST time triggers quote check and 503 WhatsApp fallback
    const futureIso = new Date(Date.now() + 19800000 + 2 * 86400000).toISOString().slice(0, 10);
    await page.fill('#arrival', futureIso);
    await page.fill('#arrivalTime', '10:30');
    const [quoteResponse] = await Promise.all([
      page.waitForResponse((res) => res.url().endsWith('/api/delivery/quote')),
      page.locator('#deliveryForm button[type="submit"]').click(),
    ]);
    expect(quoteResponse.status()).toBe(503);
    await expect(page.locator('#rates')).toContainText('A live fee is unavailable');
    const directHref = await page.locator('#direct').getAttribute('href');
    expect(decodeURIComponent(directHref || '')).toContain('PIN 501301');
    expect(decodeURIComponent(directHref || '')).toContain(`${futureIso} at 10:30 IST`);
    const unexpectedErrors = errors.filter((e) => !e.includes('status of 503'));
    expect(unexpectedErrors).toEqual([]);
  });

  test('supports full product booking, zoom, quantity, add-ons, WhatsApp URL, cart persistence, and related designs', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.addInitScript(() => {
      window.__openedUrls = [];
      window.open = (url) => {
        window.__openedUrls.push(String(url));
        return null;
      };
    });

    await page.goto('/', { waitUntil: 'networkidle' });

    // Open first product card (Red Rose Lotus Garland)
    await page.locator('#products .card').first().click();
    const modal = page.locator('#modal');
    await expect(modal).toBeVisible();
    await expect(page.locator('#titleBox')).toHaveText('Red Rose Lotus Garland');
    await expect(page.locator('#preview img')).toHaveAttribute('src', 'images/4b413844dfec63.webp');

    // Image zoom toggle
    await expect(page.locator('#magnify')).toHaveText('Zoom image');
    await page.locator('#magnify').click();
    await expect(page.locator('#preview')).toHaveClass(/zoom/);
    await expect(page.locator('#magnify')).toHaveText('Show full image');
    await page.locator('#magnify').click();
    await expect(page.locator('#preview')).not.toHaveClass(/zoom/);

    // Quantity cannot go below 1 and updates subtotal correctly (default 2 for wedding)
    await expect(page.locator('#units')).toHaveText('2');
    await expect(page.locator('#subtotal')).toHaveText('Subtotal ₹4,998');
    await page.locator('#minus').click();
    await expect(page.locator('#units')).toHaveText('1');
    await expect(page.locator('#minus')).toBeDisabled();
    await expect(page.locator('#subtotal')).toHaveText('Subtotal ₹2,499');
    await page.locator('#plus').click();
    await expect(page.locator('#units')).toHaveText('2');
    await expect(page.locator('#subtotal')).toHaveText('Subtotal ₹4,998');

    // Delivery date must not exceed event date
    const eventIso = new Date(Date.now() + 19800000 + 3 * 86400000).toISOString().slice(0, 10);
    const afterEventIso = new Date(Date.now() + 19800000 + 5 * 86400000).toISOString().slice(0, 10);
    await page.fill('#orderPin', '501301');
    await page.selectOption('#orderMode', 'Scheduled');
    await page.fill('#day', eventIso);
    await page.fill('#orderDate', afterEventIso);
    await page.selectOption('#orderTime', '10:00');
    await page.locator('#booking button[type="submit"]').click();
    await expect(page.locator('#feedback')).toHaveText(
      'Choose delivery on or before your event date.'
    );

    // Valid delivery date + add-ons + note -> WhatsApp enquiry URL & Cart
    await page.fill('#orderDate', eventIso);
    await page.locator('#booking fieldset input[value="Loose rose petals"]').check();
    await page.locator('#booking fieldset input[value="Gift card"]').check();
    await page.fill('#note', 'Deliver to mandapam gate');

    await page.locator('#ask').click();
    const opened = await page.evaluate(() => window.__openedUrls);
    expect(opened.length).toBe(1);
    const decodedEnquiry = decodeURIComponent(opened[0]);
    expect(decodedEnquiry).toContain('Red Rose Lotus Garland');
    expect(decodedEnquiry).toContain('2 piece(s)');
    expect(decodedEnquiry).toContain('PIN 501301');
    expect(decodedEnquiry).toContain('Loose rose petals, Gift card');
    expect(decodedEnquiry).toContain('Deliver to mandapam gate');

    // Add to cart -> opens #bag modal & persists across page reload
    await page.locator('#booking button[type="submit"]').click();
    await expect(page.locator('#bag')).toBeVisible();
    await expect(page.locator('#lines article')).toHaveCount(1);
    await expect(page.locator('nav .basket')).toHaveText('Cart (1)');

    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('nav .basket')).toHaveText('Cart (1)');
    await page.locator('nav .basket').click();
    await expect(page.locator('#bag')).toBeVisible();
    await expect(page.locator('#lines article')).toHaveCount(1);
    await page.locator('#lines button', { hasText: 'Remove' }).click();
    await expect(page.locator('#lines article')).toHaveCount(0);
    await expect(page.locator('nav .basket')).toHaveText('Cart (0)');
    await page.locator('#dismiss').click();

    // Related designs open correctly
    await page.locator('#products .card').first().click();
    const firstRelatedTitle = await page.locator('#related .card h3').first().textContent();
    await page.locator('#related .card').first().click();
    await expect(page.locator('#titleBox')).toHaveText(firstRelatedTitle || '');
    await page.locator('#closeBtn').click();

    expect(errors).toEqual([]);
  });

  test('supports 3D studio rotation, saved designs filter, and verified social destinations', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/', { waitUntil: 'networkidle' });

    await expect(page.locator('#count')).toHaveText('40 designs');
    await page.locator('#designs .card').first().click();
    const studioCanvas = page.locator('#preview canvas');
    await expect(studioCanvas).toBeVisible();

    await studioCanvas.focus();
    await page.keyboard.press('ArrowRight');
    await page.locator('#save').click();
    await expect(page.locator('#save')).toHaveText('♥ Saved');
    await page.locator('#closeBtn').click();

    await page.locator('#fav').click();
    await expect(page.locator('#count')).toHaveText('1 designs');
    await expect(page.locator('#designs .card')).toHaveCount(1);

    await expect(page.locator('footer a[aria-label*="Facebook"]')).toHaveAttribute(
      'href',
      'https://www.facebook.com/people/Lavish-Garlands/61597671862495/'
    );
    await expect(page.locator('footer a[aria-label*="Instagram"]')).toHaveAttribute(
      'href',
      'https://www.instagram.com/lavishgarlands/reposts/?hl=en'
    );
    await expect(page.locator('footer a[href^="https://wa.me/"]')).toHaveAttribute(
      'href',
      'https://wa.me/919133886666'
    );
    await expect(page.locator('footer a[href^="tel:"]')).toHaveAttribute(
      'href',
      'tel:+919133886666'
    );

    for (const legalRoute of [
      '/about',
      '/contact',
      '/privacy-policy',
      '/terms-and-conditions',
      '/refund-policy',
      '/shipping-policy',
    ]) {
      await expect(page.locator(`footer a[href="${legalRoute}"]`)).toBeVisible();
    }

    expect(errors).toEqual([]);
  });

  for (const routeCheck of [
    { path: '/privacy-policy', heading: 'Privacy' },
    { path: '/privacy', heading: 'Privacy' },
    { path: '/terms-and-conditions', heading: 'Terms' },
    { path: '/terms', heading: 'Terms' },
    { path: '/refund-policy', heading: 'Refund' },
    { path: '/refund', heading: 'Refund' },
    { path: '/cancellation-policy', heading: 'Refund' },
    { path: '/shipping-policy', heading: 'Shipping' },
    { path: '/shipping', heading: 'Shipping' },
    { path: '/about', heading: 'From Ghatkesar' },
    { path: '/contact', heading: 'Contact' },
  ]) {
    test(`serves ${routeCheck.path} cleanly with HTTP 200 and zero mobile overflow`, async ({
      page,
    }) => {
      const errors = attachErrorListeners(page);
      await page.setViewportSize({ width: 360, height: 800 });
      const response = await page.goto(routeCheck.path, { waitUntil: 'networkidle' });
      expect(response?.status()).toBe(200);
      await expect(page.locator('h1')).toContainText(routeCheck.heading);

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);

      const brokenImages = await page.evaluate(() =>
        Array.from(document.querySelectorAll('img'))
          .filter((img) => img.complete && img.naturalWidth === 0)
          .map((img) => img.getAttribute('src'))
      );
      expect(brokenImages).toEqual([]);

      for (const legalRoute of [
        '/about',
        '/contact',
        '/privacy-policy',
        '/terms-and-conditions',
        '/refund-policy',
        '/shipping-policy',
      ]) {
        await expect(page.locator(`footer a[href="${legalRoute}"]`)).toBeVisible();
      }

      if (routeCheck.path === '/contact') {
        await expect(page.locator('main')).toContainText(
          'Ghatkesar, Hyderabad, Telangana - 501301, India'
        );
        await expect(page.locator('main')).toContainText('lavishgarlands@gmail.com');
        await expect(page.locator('main')).toContainText('7:00 AM – 10:00 PM IST (All Days)');
      }

      expect(errors).toEqual([]);
    });
  }
});
