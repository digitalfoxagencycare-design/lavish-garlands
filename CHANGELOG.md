# Changelog

All notable changes to the **Lavish Garlands — Floral Commerce Platform** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Product options (variants): up to 12 per product, each with a label, an explicit price, a SKU and an on/off switch. Prices are checked on the server against the chosen SKU. Products without options behave as before. Stock stays per product.
- Partial (advance) online payment: admin setting for on/off, percent (10–90, default 50) and minimum order. The server computes `advanceAmount` and `balanceDue`, charges only the advance through Razorpay and checks that amount on verify, webhook and refund. New payment status `advance_paid`, a **Mark Balance Collected** action (`POST /api/v1/admin/orders/:id/balance`), and the balance shown on the receipt, `/track`, admin orders, print slip and CSV exports.
- Delivery zones with per-zone fees (`StoreSettings.zones`), a same-day order cutoff (`sameDayCutoff`, IST) and no-delivery dates (`blockedDates`), enforced by the API and shown in admin Settings. `GET /api/v1/serviceability` now returns the zone, its fee, the cutoff and blocked dates.
- In-house rider assignment: `PATCH /api/v1/admin/orders/:id/rider` (name, phone, delivery notes). Self-delivery dispatch also accepts rider details.
- Public order tracking by order number and checkout phone: `GET /api/v1/track` (rate limited, redacted view) and the `/track` page.
- Admin dashboard KPIs: total paid revenue, deliveries today, upcoming deliveries, low-stock and disabled products.
- Admin order filters for payment status, payment mode and delivery slot. Customers CSV and daily revenue CSV exports. Rider and delivery fee columns in the orders CSV.
- Storefront: zone fee in the bag summary and PIN check, cutoff and blocked-date validation, failed-payment retry notice, rider details while out for delivery.
- `backend/admin-delivery.test.js`: admin auth protection, order status transitions, raw-body Razorpay webhook HMAC and idempotency, zones, cutoff, filters, rider and public tracking.

## [1.1.0] - 2026-12-13

### Added

- Full-screen product booking modal with sticky image preview, click-to-zoom, and collapsible Product, Delivery, and Customisation & Care accordions (`dist/js/booking.js`, `dist/css/booking.css`).
- Session-persisted shopping cart (`sessionStorage`) with add/remove controls, live INR subtotal calculation, and consolidated WhatsApp checkout enquiry generation.
- Delivery PIN checker, delivery date vs. event date validation, optional add-ons (`Rose petals`, `Jasmine strings`, `Gift card`), order notes, Related Designs, and Florist's Picks.
- Verified Facebook (`61597671862495`) and Instagram (`lavishgarlands`) social icons (`dist/images/facebook.svg`, `dist/images/instagram.svg`) and modal flower crest (`dist/images/flower.png`).
- Modular ES Module JavaScript architecture (`dist/js/catalog.js`, `canvas3d.js`, `delivery.js`, `storefront.js`, `booking.js`, `main.js`) and separated stylesheets (`dist/css/main.css`, `booking.css`).
- Automated quality gates (`ESLint`, `Stylelint`, `Prettier`, `html-validate`, asset/link verifier, secret scanner), Playwright E2E suite across 5 viewports (`360px`–`1920px`) plus `axe-core` accessibility checks.
- GitHub Actions CI (`ci.yml`) and Workload Identity Federation Cloud Run CD (`deploy.yml`) workflows, Dependabot config, PR/issue templates, and full operational documentation under `docs/`.

### Changed

- Reorganized static assets cleanly under `dist/css/`, `dist/js/`, and `dist/images/`, keeping root favicons at `dist/`.
- Replaced synchronous initial 3D studio canvas rendering with `IntersectionObserver` lazy painting and preloaded the hero LCP banner for faster mobile rendering.
- Optimized all 17 JPEG photographs (`~1.31 MB` saved) and converted the high-DPI logo to `420×144` WebP (`30.4 KB`).

### Fixed

- Eliminated inline `<style>` and `<script>` blocks and replaced `innerHTML` templating with safe DOM node creation (`createElement` / `textContent` / `replaceChildren`).
- Added explicit `type="button"` / `type="submit"` attributes, input types, accessible labels, and non-breaking telephone spacing in `dist/index.html`.
- Added `/health` alongside `/healthz` and fixed Nginx `add_header` inheritance using `security-headers.snippet`.

### Security

- Enforced strict `Content-Security-Policy` (`default-src 'self'; script-src 'self'; style-src 'self'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security`.
- Configured `Cache-Control: no-store` on `/api/delivery/quote` and `no-cache, must-revalidate` on HTML.

### Known Limitations

- `POST /api/delivery/quote` intentionally returns `503 {"error":"delivery_quotes_unavailable"}` until the backend courier pricing service is connected.
- Automated CD workflow (`deploy.yml`) requires configuring Google Cloud Workload Identity Federation variables and a Cloudflare API token in GitHub repository settings.
- Customer authentication, Razorpay payments, live courier APIs, WhatsApp bot, admin panel, and Android apps remain planned future phases.

## [1.0.1] - 2026-12-12

### Added

- Transparent high-DPI Lavish Garlands gold logo (`lavish-logo.webp`) and square gold flower favicons (`favicon.png`, `favicon.ico`, `apple-touch-icon.png`).
- Cloudflare Worker edge routing (`lavish-garlands-proxy`) connecting `lavishgarlands.com` and `www.lavishgarlands.com` to Cloud Run (`asia-south1`).

## [1.0.0] - 2026-12-12

### Added

- Initial standalone Lavish Garlands landing page, 5-slide hero showcase, 4 featured products, 12-look occasion gallery, 40 interactive 3D garland concepts, delivery slot validator, and Nginx static container on Cloud Run (`lavish-garlands-web`).
