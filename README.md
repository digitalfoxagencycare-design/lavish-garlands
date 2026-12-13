# Lavish Garlands — Floral Commerce Platform

[![CI](https://github.com/digitalfoxagencycare-design/lavish-garlands/actions/workflows/ci.yml/badge.svg)](https://github.com/digitalfoxagencycare-design/lavish-garlands/actions/workflows/ci.yml)
[![Deploy Production](https://github.com/digitalfoxagencycare-design/lavish-garlands/actions/workflows/deploy.yml/badge.svg)](https://github.com/digitalfoxagencycare-design/lavish-garlands/actions/workflows/deploy.yml)

**Production Website:** https://lavishgarlands.com  
**Cloud Run Service URL:** https://lavish-garlands-web-hz7i2cbuoa-el.a.run.app  
**Current Release Status:** Static Storefront & Booking Experience (`v1.1.0` — Live in Production)

---

## Business Overview

**Lavish Garlands** is a Hyderabad-based wedding and festive floral brand located in Ghatkesar, Telangana (`501301`). The platform showcases handcrafted varmala garlands, festival arrangements (Deepavali, Bathukamma, Ugadi), custom bouquets, and interactive 3D garland concepts, enabling customers to check delivery preferences and prepare structured WhatsApp enquiries directly with the florist.

## Project Purpose

This repository delivers an independently deployable, transferable static commerce storefront for Lavish Garlands, backed by containerized Nginx hosting on Google Cloud Run and edge routing via Cloudflare Workers. Every component—GitHub repository, container build, Cloud Run service, runtime service account, and Cloudflare zone—is isolated for straightforward future handover to the client.

## Current Development Status

- **Implemented & Live:** Responsive wedding-themed storefront, 5-slide hero showcase, featured garland catalogue, 12-design occasion edit gallery, 40 interactive 3D canvas concepts, full-screen product booking interface, session-persisted shopping cart, delivery PIN/IST slot validation with intentional `503` quote fallback, custom bouquet planner, verified social links, hardened Nginx security headers, and automated CI quality gates.
- **Pending Future Backend Work:** Customer authentication, database-backed product management, admin panel, Razorpay payment gateway, courier integrations (Shiprocket Quick, Shadowfax, Borzo), live averaged delivery quotation with server-issued quote expiry, discount management, atomic slot reservations, WhatsApp Business API bot, and dedicated Android apps (Customer, Delivery, Admin). No real orders, bookings, or payments are processed by this frontend release.

---

## Verified Screenshots

| Desktop Storefront (`1366×768`)                     | Mobile Storefront (`390×844`)                     |
| --------------------------------------------------- | ------------------------------------------------- |
| ![Desktop Storefront](docs/screenshots/desktop.png) | ![Mobile Storefront](docs/screenshots/mobile.png) |

| Full-Screen Product Booking                              | Session Shopping Cart                       | Related Designs                                            |
| -------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------- |
| ![Product Booking](docs/screenshots/product-booking.png) | ![Shopping Cart](docs/screenshots/cart.png) | ![Related Products](docs/screenshots/related-products.png) |

---

## Implemented Features

- **Landing Page & Navigation:** Glassmorphic navigation pill, 5 animated hero banners with pointer parallax, swipe gestures, dot navigation, autoplay/pause controls, and `prefers-reduced-motion` support.
- **Product Catalogue & Occasion Edit:** 4 priced signature garlands (`Red Rose Lotus Garland`, `Baby Pink Rose & Gypsy Garland`, `Red Gold Special Garland`, `Daily Chamanti Garland`) and 12 illustrated reference designs (`LG201`–`LG212`) with category filters (`All designs`, `Wedding pairs`, `Festivals`).
- **Interactive 3D Garland Studio:** 40 procedural HTML5 Canvas 3D concepts (`LG–101` to `LG–140`) rendered lazily via `IntersectionObserver`, supporting colour/pattern filtering, pointer/keyboard rotation, and `localStorage` saved favourites.
- **Full-Screen Product Booking Modal:** Image zoom toggle, collapsible Product / Delivery / Customisation & Care accordions, delivery PIN check, `Instant` and `Scheduled` (IST) delivery preferences, event-date bounds validation, optional add-ons (`Rose petals`, `Jasmine strings`, `Gift card`), order notes, quantity selector (`1`–`99`), dynamic INR subtotal, Related Designs, and Florist's Picks.
- **Session Shopping Cart & WhatsApp Enquiries:** Add/remove items, `sessionStorage` persistence across page reloads, consolidated WhatsApp enquiry generation (`+91 91338 86666`), and custom bouquet enquiry form.
- **Branding & Social Links:** High-DPI transparent gold logo (`lavish-logo.webp`), gold flower favicons (`/favicon.png`, `/favicon.ico`, `/apple-touch-icon.png`, `flower.png`), verified Facebook, Instagram, Google Maps, phone, and email links.

## Planned Features (Not Yet Implemented)

- Customer authentication and account order history
- Database-backed product catalogue and inventory admin panel
- Razorpay payment gateway checkout
- Courier quote aggregation (Shiprocket Quick, Shadowfax, Borzo) with server-side average calculation, zero-floor discounts, and quote expiry
- Atomic delivery slot reservations and WhatsApp Business API bot notifications
- Customer, Delivery, and Admin Android applications

---

## Technology Stack

- **Frontend:** Vanilla HTML5, CSS3, ES Modules (`dist/js/`), HTML5 2D Canvas
- **Edge & CDN:** Cloudflare Workers (`lavish-garlands-proxy`), Cloudflare Universal SSL (`Full`), DNS management
- **Container & Runtime:** `nginxinc/nginx-unprivileged:stable-alpine` (non-root UID `101`, port `8080`, gzip, strict security headers)
- **Compute & Registry:** Google Cloud Run (`asia-south1`), Cloud Build, Artifact Registry
- **Quality & Testing:** ESLint, Stylelint, Prettier, `html-validate`, Playwright (`@playwright/test`), `@axe-core/playwright`, GitHub Actions

## Architecture Overview

```text
Browser (HTTPS)
  │
  ▼
Cloudflare Edge (lavishgarlands.com / www.lavishgarlands.com)
  ├── Worker: lavish-garlands-proxy
  │     ├── 301 redirect: www.lavishgarlands.com → lavishgarlands.com
  │     ├── Google Search Console verification route
  │     └── Reverse proxy → Cloud Run origin
  │
  ▼
Google Cloud Run (asia-south1 / lavish-garlands-web)
  └── Non-root Nginx container (port 8080)
        ├── /               → dist/index.html (no-cache, must-revalidate)
        ├── /css/, /js/     → Static assets (86400s cache, CSP strict 'self')
        ├── /images/        → Hashed product/banner assets (30d immutable)
        ├── /healthz        → 200 "ok" (container probe)
        └── /api/delivery/quote → 503 {"error":"delivery_quotes_unavailable"}
```

See [docs/architecture.md](docs/architecture.md) for full details.

---

## Repository Structure

```text
.
├── .github/
│   ├── ISSUE_TEMPLATE/
│   ├── workflows/
│   │   ├── ci.yml               # PR & main quality gates + container smoke test
│   │   └── deploy.yml           # WIF-authenticated Cloud Run CD pipeline
│   ├── dependabot.yml
│   └── pull_request_template.md
├── dist/
│   ├── css/                     # main.css, booking.css
│   ├── images/                  # 21 product/gallery/banner photos, logo, social SVGs
│   ├── js/                      # Modular ES modules (catalog, canvas3d, delivery, storefront, booking, main)
│   ├── apple-touch-icon.png
│   ├── favicon.ico
│   ├── favicon.png
│   └── index.html
├── docs/                        # Architecture, deployment, testing, rollback & handover guides
│   └── screenshots/             # Verified desktop, mobile, booking, cart & related views
├── scripts/                     # Syntax, asset/link verification, secret scanner, test server
├── tests/                       # Playwright E2E, responsive & accessibility test suite
├── Dockerfile
├── default.conf
├── security-headers.snippet
├── package.json
├── package-lock.json
├── CHANGELOG.md
├── CONTRIBUTING.md
└── SECURITY.md
```

---

## Local Development Instructions

```bash
# 1. Install development & test dependencies
npm ci

# 2. Run static preview server on http://127.0.0.1:4392
node scripts/serve-test.mjs
```

See [docs/development.md](docs/development.md) for formatting and local workflow guidelines.

## Environment Configuration

The static frontend requires no runtime secrets or environment variables. Future backend and CI/CD variables are documented in [.env.example](.env.example) and [docs/configuration.md](docs/configuration.md).

## Testing Instructions

```bash
# Static syntax, ESLint, Stylelint, html-validate, Prettier, asset & secret checks
npm run check

# Full Playwright E2E, responsive (360px–1920px) & axe accessibility tests
npm run test:e2e
```

See [docs/testing.md](docs/testing.md) for the complete verification matrix and Lighthouse benchmarks.

## Docker Build Instructions

```bash
docker build -t lavish-garlands-web:local .
docker run --rm -p 127.0.0.1:8080:8080 lavish-garlands-web:local
```

Verify locally at `http://127.0.0.1:8080/` and `http://127.0.0.1:8080/healthz`.

## Google Cloud Run Deployment

Production runs on Cloud Run (`lavish-garlands-web`, `asia-south1`) using immutable Artifact Registry image digests and a dedicated least-privilege runtime service account (`lavish-runtime`). Deployments build via Cloud Build, deploy a zero-traffic tagged revision for smoke verification, and promote `100%` traffic only after checks pass. See [docs/deployment.md](docs/deployment.md) and [docs/rollback.md](docs/rollback.md).

## Cloudflare Configuration Overview

DNS and edge routing for `lavishgarlands.com` are managed in Cloudflare:

- `lavish-garlands-proxy` Worker handles `www` → apex `301` redirects, Google Search Console verification, and HTTPS origin proxying to Cloud Run under SSL `Full`.
- All Hostinger email records (`MX`, `SPF`, `DMARC`, `DKIM`, `autoconfig`, `autodiscover`) remain preserved with `DNS only` status.

See [docs/integrations.md](docs/integrations.md).

## Security Practices

- Strict `Content-Security-Policy` (`default-src 'self'; script-src 'self'; style-src 'self'`) with zero inline scripts or styles
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security`
- Safe DOM API construction (`createElement` / `textContent` / `replaceChildren`, zero `innerHTML`)
- Non-root container execution (`nginxinc/nginx-unprivileged:stable-alpine`, `USER 101`)
- Automated secret scanning and `npm audit` vulnerability checks in CI

See [SECURITY.md](SECURITY.md).

## Version History

See [CHANGELOG.md](CHANGELOG.md) for the full release history (`v1.0.0` → `v1.1.0`).

## Troubleshooting

- **Stale assets on `https://lavishgarlands.com`:** Purge targeted URLs in Cloudflare after promoting a new Cloud Run revision.
- **`POST /api/delivery/quote` returns `503`:** Intentional until the live courier pricing backend is deployed; the UI displays a WhatsApp fallback message.
- **External `/healthz` returns `404` on `*.run.app`:** Expected Google Cloud Run frontend (GFE) behaviour (`GFE` reserves `/healthz` externally; use `/health` externally or `/healthz` inside the container).

## Client Handover Instructions

Complete transfer steps for GitHub repository ownership, Google Cloud billing/project isolation, and Cloudflare zone/Worker ownership are documented in [docs/handover.md](docs/handover.md).

---

## Proprietary Ownership Notice

Copyright © 2026 Lavish Garlands. All rights reserved.  
This codebase, visual assets, and infrastructure configuration are proprietary software developed exclusively for Lavish Garlands under the agreed client contract. Unauthorized copying, redistribution, or open-source licensing is not permitted without explicit written approval from the owner.
