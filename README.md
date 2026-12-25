# Nyx Store 3.0 — Commerce & WhatsApp Ops Blueprint

A clean, modular e-commerce storefront and operations kit: HTML5, Tailwind CSS, vanilla JavaScript, and a small Express API with server-authoritative pricing.

See **[BUYER_HANDOFF.md](./BUYER_HANDOFF.md)** for the architecture map, endpoint reference, Google Sheets setup, and deployment checklist. Read **[docs/sales-readiness.md](./docs/sales-readiness.md)** for exactly what is production-ready today and what is not.

## Key Features
- **Storefront & cart:** search, category filters, sorting, dark mode, escaped rendering, stock hints, promo codes (`NYX10`, `WELCOME15`). The cart is per-browser (`localStorage`) — no shared cart between shoppers.
- **Server-authoritative orders:** the browser sends only `productId` + `quantity`. The server prices lines from the catalogue, applies the promo and the free-delivery threshold, checks and decrements stock in one serialized transaction, and always creates the order as `pending`.
- **3 Checkout Flows:** card via **Paystack** (verified server-side against the Paystack API, and settled by a signed webhook when the customer never returns to the tab), **Order via WhatsApp** (`WA-YYYYMMDD-XXXX` order IDs + pre-filled `wa.me` links), and **Pay on Delivery**.
- **Token-based receipts:** every order returns a per-order access token; receipts and "My Orders" read orders with it, so order links are not enumerable and no login is required.
- **One pricing engine:** `pricing.js` is shared by the browser *and* the server, so displayed and charged totals cannot drift.
- **Operations & Reconciliation Kit (`ops-kit/` & `lib/`):** gateway CSV reconciliation engine, Google Apps Script Sheets template, 3-touch abandoned-cart recovery scripts, and agent-ready prompts.

## API
| Method | Endpoint | Access |
|---|---|---|
| `GET` | `/api/products` | public, read-only |
| `POST` | `/api/orders` | public, rate-limited, server-priced |
| `GET` | `/api/orders/:id?token=…` | requires that order's access token |
| `POST` | `/api/payments/verify` | requires the order's token; calls Paystack with the secret key |
| `POST` | `/api/payments/paystack/webhook` | Paystack → server; HMAC-SHA512 signature checked, settles paid orders |
| `POST` | `/reconcile-preview` | local/demo reconciliation helper |
| `GET` | `/health` | liveness |

Static hosting is an allowlist: only the storefront's HTML/JS/CSS files are ever served, so `db.json`, `.env`, and server sources cannot leak.

## Quick Start
Requires Node 20 or newer.
```bash
npm install
npm test          # 53 tests: pricing, orders API, payments/webhook, reconciliation, storage, Vercel entry
npm start         # http://localhost:3000
npm run db:reset  # restore the demo catalogue after poking at the store
```

`npm start` runs `bin/server.js`. The entry point is deliberately not in the
repository root: Vercel's Node preset would adopt a root `server.js` as the whole
deployment and bypass `api/[...path].js`.

CI runs the full suite on Node 20, 22 and 24 plus a production-dependency audit and a delivery-package check (`.github/workflows/ci.yml`).

`db.seed.json` is the committed demo catalogue. On first run the server copies it to `db.json` (gitignored) and writes changes there, so your git status stays clean.

## Configuration
- **`config.js`** — store name, currency, delivery fee + free-delivery threshold, promo codes, Paystack *public* key, WhatsApp merchant number. Shared with the server.
- **`.env`** — `PAYSTACK_SECRET_KEY` (required for card verification), optional `PORT`.
- **`API_URL`** defaults to same-origin; override per environment with `window.NYX_API_URL` or `?api=https://api.example.com` instead of editing code.
- **Storage** — `lib/db.js` writes `db.json` by default. If `KV_REST_API_URL` + `KV_REST_API_TOKEN` (Vercel KV / Upstash) are present it uses that instead, which is what makes a serverless deploy durable. Both backends are covered by tests.

## Deploying
- **Vercel:** push the branch and deploy the `nyx-store` project (`vercel.json` is committed). Full instructions, including the storage choice and DNS: **[docs/deployment-vercel.md](./docs/deployment-vercel.md)**.
- **VPS / Render / Railway / Docker:** `npm ci && npm start`, then put a reverse proxy and TLS in front. `db.json` persists on disk as long as the volume does.

## Licence
Released under the **Nyx Store Commercial Licence (Single Site)** — see [LICENSE](./LICENSE). It covers one live storefront plus one staging deployment, includes 30 days of installation support, and excludes resale or agency use (those need a separate licence).

See [CHANGELOG.md](./CHANGELOG.md) for what changed in each version.

## Support
Thirty days of email support for installation questions and bug reports, counted from your date of purchase: **adramuhammad3@gmail.com**. Please include your Node version, the command you ran, and the exact error text. Custom features, design changes, hosting setup and catalogue migration are quoted separately.

## Documentation
| Document | Purpose |
|---|---|
| [BUYER_HANDOFF.md](./BUYER_HANDOFF.md) | Architecture, endpoints, Sheets setup, deployment checklist |
| [docs/sales-readiness.md](./docs/sales-readiness.md) | What is ship-safe, known limitations, buyer-facing disclosures |
| [docs/deployment-vercel.md](./docs/deployment-vercel.md) | Vercel (and Node host) deployment, storage backends, DNS, payments |
| [docs/recommendations.md](./docs/recommendations.md) | Full engineering review with prioritised fixes |
| [docs/licensing.md](./docs/licensing.md) | Draft single-site licence + agency/white-label terms *(seller notes — remove before delivering to a buyer who already has their own)* |
| [docs/listing-copy.md](./docs/listing-copy.md) | Listing description, pricing anchors, shot list, first-week plan *(seller notes)* |
