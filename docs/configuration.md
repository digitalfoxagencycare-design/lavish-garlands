# Configuration Reference

## Nginx (`default.conf` & `security-headers.snippet`)

- Listens on port `8080` (`server_tokens off`, gzip compression enabled).
- Security headers applied consistently across every `location` block via `security-headers.snippet`:
  - `Content-Security-Policy`: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self' https://wa.me; frame-ancestors 'none'; upgrade-insecure-requests`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
- Cache policies:
  - HTML (`/`, `/index.html`): `Cache-Control: no-cache, must-revalidate`
  - Content-hashed photos (`/images/<14-hex>.{jpeg,webp}`): `Cache-Control: public, max-age=2592000, immutable`
  - Other static assets (`/css/*`, `/js/*`, logo, favicons, SVGs): `Cache-Control: public, max-age=86400, must-revalidate`
  - Dynamic/health routes (`/api/delivery/quote`, `/healthz`, `/health`): `Cache-Control: no-store`

## Container Configuration (`Dockerfile`)

- Base image: `nginxinc/nginx-unprivileged:stable-alpine`
- Runs as non-root `USER 101`
- Exposes port `8080`
- Excludes dev/test/docs artifacts via `.dockerignore` and `.gcloudignore`

## Future Backend Environment Variables

See [.env.example](../.env.example). All future API keys (Razorpay, Shiprocket Quick, Shadowfax, Borzo, WhatsApp Cloud API) must be stored in Google Secret Manager and injected only into backend services.
