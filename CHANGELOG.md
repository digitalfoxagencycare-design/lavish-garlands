# Changelog

All notable changes to the **Lavish Garlands — Floral Commerce Platform** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
