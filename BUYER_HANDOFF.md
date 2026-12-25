# Nyx Store 3.0 — Buyer Handoff & Deployment Blueprint

## Overview
Nyx Store 3.0 is a turnkey e-commerce storefront + WhatsApp Commerce operations kit: a responsive Tailwind storefront, three checkout paths (**Paystack**, **Order via WhatsApp**, **Pay on Delivery**), a small Express API with **server-authoritative pricing**, a standalone CSV reconciliation module, and an AI operations prompt pack.

Two design decisions worth knowing before you read the code:

1. **The browser never decides money.** It sends `productId` + `quantity`; the server prices the order, applies the promo and free-delivery threshold, validates stock, and marks the order `pending`. Card payments are confirmed by calling Paystack with your secret key — a browser callback cannot mark an order paid.
2. **No accounts, by design.** Checkout is guest checkout, and every order returns a per-order *access token*. Receipts and "My Orders" read the order with that token, so a receipt link reveals nothing without it. If you need logins (wishlists, loyalty, saved addresses), add your own auth and keep the same ownership check — see [docs/sales-readiness.md](./docs/sales-readiness.md).

---

## Repository Layout

```text
Nyx_Store_3.0_Blueprint/
├── public/                    # Everything the browser loads (Vercel serves this as static output)
│   ├── index.html             # Product catalogue, search/filter/sort, cart drawer + Quick WhatsApp
│   ├── checkout.html          # Multi-method checkout (Paystack, WhatsApp, Pay on Delivery)
│   ├── success.html / .js     # Order receipt (fetched with the order's access token)
│   ├── orders.html / .js      # "My Orders" — receipts saved in this browser
│   ├── config.js              # Shared store config: API_URL, delivery, promo, Paystack public key, WhatsApp
│   ├── pricing.js             # Pricing rules used by BOTH browser and server
│   ├── storage.js             # Per-browser cart + order receipts (localStorage)
│   ├── script.js / checkout.js / theme.js / whatsapp-checkout.js
│   └── tailwind.css           # Prebuilt stylesheet (no build step)
├── lib/                       # Server modules. NOT endpoints — Vercel would publish every file in api/
│   ├── app.js                 # Express app: static allowlist + API + rate limits + security headers
│   ├── db.js                  # JSON store: file backend (atomic writes) or kv backend (Vercel/Upstash)
│   ├── orders.js              # Validation, server-side pricing, stock, order creation
│   ├── paystack.js            # Payment verification + webhook signature checks
│   ├── reconcile-csv.js       # Matches WhatsApp orders against gateway/bank CSV rows
│   └── sheets-webhook.js      # Google Apps Script template for the Sheets mirror
├── api/
│   └── [...path].js           # The single Vercel function; wraps lib/app.js
├── bin/
│   └── server.js              # Node entry point (npm start). Not in the root: Vercel's Node
│                              # preset would adopt a root-level server.js as the whole deployment
├── vercel.json                # outputDirectory: public, function config, catch-all rewrite
├── db.seed.json               # Committed demo catalogue (SKU-101..108) + one sample order
├── db.json                    # Working database, generated on first run, gitignored
├── scripts/
│   ├── reset-db.js            # npm run db:reset
│   ├── build-delivery.js      # npm run package:delivery
│   └── verify-markup.js       # optional DOM check for the XSS regression (needs jsdom)
├── test/                      # node:test — pricing, orders API, payments, reconciliation, storage, Vercel entry
├── ops-kit/
│   ├── prompts/               # house-rules.md, price-check.md, reconciliation.md
│   ├── templates/             # recovery-flows.md (3-touch abandoned cart)
│   └── sheets-schema.json     # Column headers for the 5-tab tracker
├── docs/
│   ├── sales-readiness.md     # Ship-safe scope, limitations, disclosures
│   ├── deployment-vercel.md   # Vercel deploy, storage backends, DNS, payments
│   └── recommendations.md     # Engineering review + roadmap
```

---

## API Reference

| Method | Endpoint | Notes |
|---|---|---|
| `GET` | `/api/products` | Public, read-only, storefront fields only (no internal/ops columns) |
| `POST` | `/api/orders` | Rate-limited (20/min/IP). Body: `{ items:[{productId,quantity}], customer:{name,email,phone,address,city}, promoCode?, paymentMethod }`. Returns `{ order, accessToken }`. Prices, discounts, delivery and stock are decided here. |
| `GET` | `/api/orders/:id?token=…` | Requires the order's `accessToken`. Wrong or missing token returns 404, so ids are not probeable. |
| `POST` | `/api/payments/verify` | Requires the order token. Calls Paystack `transaction/verify` with `PAYSTACK_SECRET_KEY`, checks amount + currency, then marks the order paid. Returns `503` when no secret key is configured. |
| `POST` | `/api/payments/paystack/webhook` | Paystack → server only. Verifies `x-paystack-signature` (HMAC-SHA512 of the raw body), then settles the order for `charge.success`. Idempotent, and acknowledges unhandled events so Paystack stops retrying. |
| `POST` | `/reconcile-preview` | Local/demo reconciliation helper (payloads capped at 5,000 rows). |
| `GET` | `/health` | Liveness probe. |

Static files are served from an **allowlist** (`PUBLIC_FILES` in `lib/app.js`) — adding a page means adding it there deliberately, so stray database, env, or markdown files can never leak.

---

## 15-Minute Launch Checklist

1. **Install, test, run** (Node 20 or newer):
   ```bash
   npm install
   npm test
   npm start
   ```
   Open `http://localhost:3000`. The server seeds `db.json` from `db.seed.json` automatically.
2. **Configure the store in `config.js`:**
   - Set `STORE_CONFIG.whatsapp.merchantNumber` (international format, no `+`).
   - Replace `STORE_CONFIG.paystack.publicKey` with your Paystack public key.
   - Adjust `STORE_CONFIG.delivery` — the free-delivery threshold is applied by `pricing.js` on both sides.
   - Leave `API_URL` alone unless the API lives on another domain.
3. **Enable card payments:** put your `PAYSTACK_SECRET_KEY` in `.env`. Without it the storefront still works for WhatsApp and Pay-on-Delivery orders, and card orders stay `pending` (test mode).
4. **Register the webhook:** in the Paystack dashboard → Settings → API Keys & Webhooks, set the webhook URL to `https://YOUR_DOMAIN/api/payments/paystack/webhook`. This is what settles orders when a customer pays and closes the tab. Locally, expose the server with a tunnel if you want to test it end to end (the test suite signs its own events, so `npm test` covers it without a tunnel).
5. **Optional Google Sheets order mirror:** paste the handler from `lib/sheets-webhook.js` into your Sheet's Apps Script, deploy as a Web App, then set `STORE_CONFIG.whatsapp.sheetsWebhookUrl` and `enableSheetsWebhook: true`.
6. **Activate AI store operations (`ops-kit/`):** pin `ops-kit/prompts/house-rules.md`, then schedule `price-check.md` (morning) and `reconciliation.md` (evening) against staging tabs.

---

## Handover & Production Notes
- **Buyer supplies:** custom domain, hosting, WhatsApp Business number, Paystack keys, Google Workspace/Sheets copy.
- **Before going public:** delete the demo order from `db.seed.json` (or reset and remove it), and set a real Paystack secret key.
- **Scaling past a pilot:** `db.json` is a single-instance store — fine for one small store on one server, not for horizontal scaling or concurrent write bursts. The storage seam is `lib/db.js` (`read` / `write` / `transaction`); it already ships a kv backend for serverless hosts, and swapping in Postgres/Supabase means reimplementing those three functions without touching the routes or the payment logic. See `docs/deployment-vercel.md`.
- **What is intentionally not included:** customer accounts and an admin dashboard. See [docs/sales-readiness.md](./docs/sales-readiness.md) for why and what to add first.
