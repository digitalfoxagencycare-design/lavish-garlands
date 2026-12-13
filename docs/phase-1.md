# Lavish Garlands D2C

## Local walkthrough

Use Node 22.14+ and npm. Install with `npm ci` and `npm ci --prefix backend`. Run `npm run demo` to serve the site and API on http://127.0.0.1:8081. The demo is loopback only, uses an in-memory store and prints one randomly generated demo admin login at startup. Sign up as a customer on the storefront. Visit /admin in another tab. Refresh or wait 12 seconds on the tracking screen to see updates. The demo resets when stopped.

## Service boundary

The existing Nginx deployment keeps the original KYC pages, headers, quote endpoint, clean URLs and health checks. The static catalog supports WhatsApp enquiries until the API is enabled. The static deployment alone does not accept orders or credentials. Deploy the isolated API separately, then route only /api/v1/* to it on the same origin, without caching. Retain the /api/v1 prefix. Verify catalog.json returns online true before announcing checkout. The Nginx container must never include backend or environment files.

Run the API from backend with `npm start`. Keep backend and dist/api/v1/catalog.json in their relative paths for seed imports. Inject production values through a secret manager. The checked-in example contains placeholders only. Use a distinct least-privilege Atlas user, a transaction-capable cluster, the exact lavish_garlands_prod database, a random JWT secret and the exact public WEB_ORIGIN. Configure a trusted ingress with client-specific rate limiting before scaling across instances. Runtime rate counters are per process. Set ADMIN_PHONE and ADMIN_PASSWORD only for `npm run seed` in backend. This seeds missing records, never overwrites credentials, and creates no demo account. No payment or SMS provider secrets are needed.

Confirm the proposed serviceable PIN list, ₹149 delivery fee, ₹3,000 free threshold, lead times and six additional SKU prices and photographs with the florist. Existing gallery images illustrate the additional designs. Amounts are integer INR. Slots and preparation cutoffs use IST. Today's revenue counts paid, non-cancelled orders placed today. COD requires confirmation of collection. Product deletion is reversible deactivation. Razorpay and automatic delivery dispatch remain disabled until Phase 2. No OTPs are sent. Optional six-digit customer PINs are rate limited.

## Verification

Run `npm run check`, `npm run build`, `npm run lint --prefix backend`, `npm test --prefix backend`, `npm run test:e2e` and `node scripts/verify-commerce.mjs`. The build verifies the protected Git blob hashes and prepares build/ from dist/. Use local Chrome, or Playwright Chromium in CI.

For the optional live test set LAVISH_TEST_URI to the isolated empty Atlas database lavish_test and set TEST_MONGO=1 for the backend tests only. The test refuses an existing collection. It drops only lavish_test after successful assertions. If a run fails, inspect retained records before deciding whether to retry. Never use application databases for tests.
