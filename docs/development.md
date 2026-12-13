# Local Development Guide

## Prerequisites

- Node.js `22+` (verified on `v26.14.0`) and `npm`
- Google Chrome or Playwright Chromium for E2E tests
- Docker (optional, for local container smoke tests)

## Setup & Preview

```bash
npm ci
node scripts/serve-test.mjs
```

Open `http://127.0.0.1:4392/` (or set `PORT=4391` to preview on port `4391`).

## Formatting & Linting

```bash
# Auto-format HTML, CSS, JS, JSON, YAML, and Markdown
npm run format:write

# Run all static checks (syntax, ESLint, Stylelint, html-validate, Prettier, assets, secrets)
npm run check
```

## Editing Guidelines

- Store all catalogue data in `dist/js/catalog.js` rather than duplicating arrays in UI modules.
- Keep `dist/index.html` free of inline `<script>` and `<style>` blocks so the strict `Content-Security-Policy` remains intact.
- Use `document.createElement`, `textContent`, and `replaceChildren` instead of `innerHTML`.
- Never place credentials, client personal data, or unrelated project links in `dist/`.
