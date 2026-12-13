# Architecture Overview

## Design Principles

1. **Strict Client Isolation:** Lavish Garlands runs in its own GitHub repository, Cloud Run service (`lavish-garlands-web`), dedicated runtime service account (`lavish-runtime`), Artifact Registry image path, and Cloudflare Worker (`lavish-garlands-proxy`). It shares zero code, databases, secrets, or deployment pipelines with other client systems.
2. **Zero-Dependency Static Frontend:** Built with standard HTML5, modular CSS (`dist/css/`), and native browser ES Modules (`dist/js/`)—requiring no runtime framework or bundler.
3. **Hardened Container Serving:** Packaged on `nginxinc/nginx-unprivileged:stable-alpine` listening on port `8080` as non-root `USER 101`.

## Request Flow

```text
User Browser
  │ HTTPS (TLS 1.3)
  ▼
Cloudflare Edge (lavishgarlands.com / www.lavishgarlands.com)
  ├── Worker: lavish-garlands-proxy
  │     ├── www.lavishgarlands.com ──(301)──► https://lavishgarlands.com
  │     ├── /google761ee6a15351c637.html ──► 200 verification token
  │     └── All other paths ──► HTTPS proxy to Cloud Run origin
  ▼
Google Cloud Run (asia-south1 / lavish-garlands-web)
  └── Nginx Container (port 8080)
        ├── /                      ──► dist/index.html (no-cache, must-revalidate)
        ├── /css/*, /js/*          ──► Static assets (86400s cache)
        ├── /images/<hash>.{jpeg,webp} ──► Hashed photos (30d immutable)
        ├── /healthz, /health      ──► 200 "ok"
        └── /api/delivery/quote    ──► 503 {"error":"delivery_quotes_unavailable"}
```

## Frontend Module Boundaries

- `dist/js/catalog.js` — Brand links, hero slide definitions, featured products, gallery looks, 3D studio tones/styles, and currency helpers.
- `dist/js/canvas3d.js` — Procedural 3D garland renderer and drag/keyboard rotation bindings.
- `dist/js/delivery.js` — IST date/time validation, delivery slot UI state, WhatsApp URL builder, and `/api/delivery/quote` fetch wrapper.
- `dist/js/storefront.js` — Hero slideshow, lazy-rendered 3D studio grid, occasion gallery tabs, delivery availability form, and bouquet planner.
- `dist/js/booking.js` — Full-screen booking modal, image zoom, PIN checker, quantity/subtotal math, `sessionStorage` shopping cart, related designs, and WhatsApp checkout.
- `dist/js/main.js` — Entry point wiring `localStorage` saved designs with storefront and booking controllers.
