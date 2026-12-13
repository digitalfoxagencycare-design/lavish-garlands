# Testing & Verification Guide

## Automated Quality Gates (`npm run check`)

| Check                  | Command                | Purpose                                                                        |
| ---------------------- | ---------------------- | ------------------------------------------------------------------------------ |
| JS Syntax              | `npm run lint:syntax`  | Runs `node --check` on all 13 `.js`/`.mjs` files                               |
| ESLint                 | `npm run lint:js`      | Enforces ES2024 rules, `no-console`, `eqeqeq`, `prefer-const`                  |
| Stylelint              | `npm run lint:css`     | Validates `dist/css/main.css` and `dist/css/booking.css`                       |
| HTML Validation        | `npm run lint:html`    | Validates `dist/index.html` semantics and accessibility attributes             |
| Prettier               | `npm run format:check` | Ensures uniform formatting across source and config files                      |
| Asset & Link Integrity | `npm run lint:assets`  | Confirms UTF-8 encoding, 0 broken links, 0 unused assets, verified social URLs |
| Secret Scanner         | `npm run lint:secrets` | Scans all tracked files for keys, tokens, and private credentials              |

## End-to-End Browser Suite (`npm run test:e2e`)

Playwright (`tests/storefront.spec.mjs`) tests against `scripts/serve-test.mjs` across 5 viewports (`360×800`, `390×844`, `768×1024`, `1366×768`, `1920×1080`) plus `@axe-core/playwright` (`wcag2a`, `wcag2aa` including color contrast):

- Zero JS/console errors and zero horizontal overflow on all 5 viewports
- All 5 hero banners, slide dots, next/prev navigation, autoplay, and pause toggle
- Delivery PIN validation, past IST rejection, future IST scheduling, and `503` WhatsApp fallback
- Full-screen product booking modal, zoom, quantity `1`–`99` & subtotal math, delivery vs. event date guard, add-ons, order note, WhatsApp enquiry URL formatting, `sessionStorage` cart persistence across reloads, item removal, and related design navigation
- 3D Studio rotation, `localStorage` saved designs filter, and verified Facebook/Instagram/WhatsApp/Tel links

## Lighthouse Results (Pre-Deployment Local Benchmark)

| Audit          | Mobile (`Slow 4G`) | Desktop |
| -------------- | ------------------ | ------- |
| Performance    | 99                 | 100     |
| Accessibility  | 100                | 98      |
| Best Practices | 100                | 100     |
| SEO            | 100                | 100     |
| LCP            | 2.2 s              | 0.7 s   |
| CLS            | 0.003              | 0.002   |

_(Production live Lighthouse scores on `https://lavishgarlands.com` are measured separately after deployment.)_

## Note on Cloud Run `/healthz`

Google Cloud Run's external HTTP proxy (GFE) reserves `/healthz` for internal probes and returns an edge `404` for external `/healthz` requests. Nginx serves `200 "ok"` on both `/healthz` (for container and Docker CI smoke checks) and `/health` (for external HTTPS health verification).
