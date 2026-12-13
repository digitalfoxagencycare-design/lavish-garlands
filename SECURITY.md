# Security Policy

## Supported Scope

This repository hosts the public-facing static storefront and container configuration for **Lavish Garlands** (`https://lavishgarlands.com`).

## Security Controls Implemented

- **Strict Content Security Policy (CSP):** `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; upgrade-insecure-requests`. Zero inline scripts or styles are used.
- **Transport & Frame Protection:** HTTPS enforced at Cloudflare (`Full`) and Cloud Run, paired with `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and restrictive `Permissions-Policy`.
- **Safe DOM Construction:** All dynamic cards, modal previews, cart lines, and hero text updates use DOM APIs (`document.createElement`, `textContent`, `replaceChildren`) rather than `innerHTML`.
- **Container Least Privilege:** Runs `nginxinc/nginx-unprivileged:stable-alpine` as non-root `USER 101` on port `8080`, with a dedicated GCP runtime service account (`lavish-runtime`) holding no project-wide IAM roles.
- **Zero Frontend Secrets:** No API tokens, courier credentials, payment keys, or personal data are stored in client-side code, Docker images, or Git history. Future backend secrets will live in Google Secret Manager.

## Reporting a Vulnerability

Please report any security issues privately to the project maintainer at `lavishgarlands@gmail.com`. Do not open public GitHub issues with exploit details or sensitive operational data.
