# Changelog

Notable changes to the Nyx Store package. Buyers care about this file because it answers "is this maintained?" — keep it honest and short.

## 3.1.0 — 2026-12-25

**Security and correctness (the reason this version exists)**
- Replaced the open `json-server` CRUD router with an explicit Express API. `/users`, `/cart`, and all product writes are gone; the catalogue is public read-only.
- Orders are priced server-side. The browser sends only `productId` + `quantity`; prices, promo discounts, delivery and totals are computed on the server from the catalogue.
- Stock is validated and decremented inside one serialized transaction; over-stock orders return `409` with per-line detail and change nothing.
- Card payments verified server-side against Paystack (`/api/payments/verify`), plus a signed webhook (`/api/payments/paystack/webhook`) that settles orders when the customer never returns to the tab. HMAC-SHA512 signature checked against the raw body; idempotent on replay.
- Order receipts are protected by per-order access tokens; `GET /api/orders/:id` returns 404 without the matching token.
- Static hosting is now an allowlist. `db.json`, `db.seed.json`, `.env`, server sources, and markdown are never served.
- Fixed a stored-XSS pattern: markup is built from `data-*` attributes with one delegated click listener instead of interpolated inline handlers.
- Rate limits on order creation and payment verification; JSON body limit; `nosniff`, frame and referrer headers; `x-powered-by` disabled.

**Behaviour changes (read before upgrading)**
- The cart moved to the browser (`localStorage`, `storage.js`). It is per-visitor and no longer an API resource.
- Customer accounts were removed: `auth.js`, `login.html`, `signup.html`, `account.html`. Checkout is guest checkout with token-based receipts. Re-add real auth (session cookie + argon2) if you need accounts.
- `data.json` was renamed: `db.seed.json` is the committed seed, `db.json` is the gitignored working copy, created on first run. `npm run db:reset` restores it.
- Free delivery above `STORE_CONFIG.delivery.freeThreshold` is now actually charged as free (it was configured but unused).
- `API_URL` defaults to same-origin; override with `window.NYX_API_URL` or `?api=…`.
- The reconciler now flags likely partial transfers on otherwise-unpaid orders instead of reporting them as never paid.

**Tooling**
- `npm test` — 43 tests across pricing, orders API, payments webhook, reconciliation and markup safety.
- Runtime dependency reduced to Express only; `npm audit` reports 0 vulnerabilities.
- CI (`.github/workflows/ci.yml`): syntax check, full suite and `npm audit` on Node 20/22/24, plus a job that builds the delivery archive and fails if it contains seller notes, git history, dependencies or live keys.
- `npm run package:delivery` — builds the buyer-facing archive (`Nyx_Store_<version>_delivery.zip`) with `node_modules`, `.git`, `db.json`, `.env` and the three seller documents excluded.
- `scripts/reset-db.js`, `scripts/verify-markup.js` (optional jsdom check).
- Minimum Node version raised to 20 (Node 18 is end-of-life).

## 3.0.0 — baseline

Initial package: storefront, three checkout flows, `json-server` demo backend, reconciliation engine, Sheets webhook template, ops-kit prompts, buyer handoff docs.
