# Deploying Nyx Store to Vercel

Nyx Store is a small Express app with four HTML pages. It runs unchanged on a
Node host (VPS, Render, Railway, Docker) and, since 3.1.1, as a single Vercel
function with the browser assets served from the CDN.

This document covers both, and is honest about the one thing Vercel cannot give
you for free: a writable disk.

---

## 1. How the repository is laid out

```
public/                 browser assets — Vercel serves this as static output
  index.html checkout.html success.html orders.html
  tailwind.css config.js pricing.js storage.js theme.js
  script.js checkout.js success.js whatsapp-checkout.js
lib/                    server modules (NOT endpoints)
  app.js                the Express app: routes, headers, rate limits
  db.js                 storage: JSON file or kv backend
  orders.js             order building, pricing, stock, tokens
  paystack.js           payment verification + webhook signatures
  reconcile-csv.js      order exports
  sheets-webhook.js     optional Google Sheets mirror
api/[...path].js        the one Vercel function, wraps lib/app.js
bin/server.js           Node entry point (npm start) — must stay out of the root
vercel.json             output dir, function config, catch-all rewrite
```

The split exists for one reason: **every `.js` file in `api/` becomes a public
HTTP endpoint on Vercel.** Server modules therefore live in `lib/`, and `api/`
holds only the function entry point. Do not move `db.js` or `orders.js` back
into `api/` when you edit things.

`vercel.json` sets `outputDirectory: public` and rewrites anything that is not a
static file to `/api/[...path]`, so the storefront, `/health` and `/api/*` are
all served by the same Express app — the same code you run locally.

Two traps, both hit during the first deploy of this repository:

1. **Vercel's Node preset looks for an entrypoint and adopts it.** The build log
   said "Build complete — Using server.js as the root entrypoint", which routes
   the deployment at a file that is not a `(req, res)` handler instead of at
   `api/[...path].js`. The preset follows `package.json`'s `main` field, so both
   were removed from the equation: the Node entry point lives in
   `bin/server.js`, `main` is not declared, and `npm start` names the file
   explicitly. Do not add a root `server.js`, `index.js` or `app.js`, and do not
   re-add `main`.
2. **Every file in `api/` is a public endpoint.** Server modules belong in
   `lib/`. A stray `api/orders.js` would answer `https://<domain>/api/orders.js`
   with its source-level exports instead of your orders route.

---

## 2. Deploy to Vercel

The project is already linked to `Adrasi/Nyx_Store_2.7`. To deploy a branch:

1. Push the branch to GitHub.
2. In the Vercel dashboard, open the `nyx-store` project → **Deployments** →
   **Deploy** (or connect the branch and push again once
   *Settings → Git → Ignored Build Step* allows it).

Command line, if you prefer the CLI:

```bash
npm i -g vercel
vercel link            # pick the nyx-store project
vercel deploy --prod   # or without --prod for a preview URL
```

After a deploy, confirm which entrypoint was used in the build log: it should
say the functions were built from `api/[...path].js`, not from a root server
file.

Nothing is built: there is no bundler step, Vercel only installs `express` and
packages `public/` + the function.

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `PAYSTACK_SECRET_KEY` | for card payments | Verifies payments on `/api/payments/verify` and validates webhook signatures. Without it card orders stay `pending` and the API answers `503`. |
| `KV_REST_API_URL` | for durable data | Upstash/Vercel KV REST endpoint. Presence of this + the token switches storage to kv. |
| `KV_REST_API_TOKEN` | for durable data | Token for the above. |
| `NYX_DB_FILE` | no | File-backend path. On Vercel set it to `/tmp/nyx-store-db.json`, or omit it to use the file bundled with the function. |

`KV_REST_API_URL`/`KV_REST_API_TOKEN` may also be supplied as
`UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` — useful if you create the
database directly at upstash.com instead of through the Vercel Marketplace.

---

## 3. Storage: choose your trade-off

The application keeps one JSON document: products, orders and their access
tokens. Two backends read and write it; the same routes work with either.

### kv backend — recommended for Vercel

Serverless functions get a read-only filesystem plus a `/tmp` that belongs to one
instance and disappears when it is recycled. Orders written to disk will vanish,
and two concurrent instances will not see each other's orders. A kv backend
fixes both:

1. Vercel dashboard → **Storage** → **Create Database** → **Upstash for Redis**
   (the Marketplace integration; the free tier is enough for a pilot store).
2. Connect it to the `nyx-store` project, environment = Production (and Preview
   if you want preview deploys to work).
3. Vercel injects `KV_REST_API_URL` and `KV_REST_API_TOKEN` automatically.
4. Redeploy so the function picks them up.

The first request to an empty store seeds it from `db.seed.json`, so the
catalogue appears immediately. `NYX_KV_KEY` (default `nyx:store:db`) names the
single Redis key holding the document.

Behaviour to know about: each order is a read-modify-write over the network with
no distributed lock. That is fine for a pilot store's traffic (a handful of
orders per minute), but two orders landing in the same millisecond can race on
the stock counter. If the store gets busy, move the document into Postgres and
make stock a `UPDATE ... WHERE stock >= n`.

### file backend — Node hosts, local development

`db.json` is created from `db.seed.json` on first run and written atomically
(temp file + rename). This is the default whenever the kv variables are absent,
so `npm start` on a VPS keeps working with no configuration.

Without the kv variables on Vercel, the app still runs — `/tmp` is writable — but
orders are per-instance and disappear on redeploy or recycle. Treat that mode as
a demo: it is enough to click through the store, not enough to take money.

---

## 4. Connect the domain

1. Vercel → project → **Settings → Domains → Add**.
2. Add the apex and `www` (`www` redirecting to the apex, or the reverse).
3. At your registrar, point DNS at Vercel:
   - apex `A 76.76.21.21`
   - `www` `CNAME cname.vercel-dns.com`
4. Wait for the certificate; Vercel reports "Valid Configuration" when it is live.

**Deployment protection:** the team's default is Vercel Authentication for
deployments that are not on a custom domain. If `*.vercel.app` opens a login
wall, either add the custom domain (which is exempt) or turn off
**Settings → Deployment Protection → Vercel Authentication** for this project.

---

## 5. Payments

`PAYSTACK_SECRET_KEY` is enough for `/api/payments/verify`. For the webhook, in
the Paystack dashboard → **Settings → API Keys & Webhooks**, set the webhook URL
to:

```
https://<your-domain>/api/payments/paystack/webhook
```

The handler verifies the `x-paystack-signature` HMAC over the raw body, ignores
anything that is not `charge.success`, and settles an order only when amount and
currency match. Signature failures return `401`; authentic-but-wrong events
return `200` so Paystack stops retrying.

---

## 6. Verify a deployment

```bash
curl -s https://<domain>/health                      # {"status":"ok","version":"3.1.0"}
curl -s https://<domain>/api/products | head -c 200  # the catalogue
curl -s -o /dev/null -w '%{http_code}\n' https://<domain>/db.json          # 404
curl -s -o /dev/null -w '%{http_code}\n' https://<domain>/lib/db.js        # 404
```

Then click through: add an item, check out with Pay on Delivery, and open the
receipt link in **My Orders** — the order must be readable with its token and
`404` without it.

If `/api/products` returns `500`, the storage call failed: check the kv
variables and the Upstash database status. If the storefront HTML loads but every
page 404s, `outputDirectory` and `public/` have drifted apart.

---

## 7. Local development (unchanged)

```bash
npm ci
npm run db:reset     # db.json from db.seed.json
npm start            # http://localhost:3000
npm test             # 53 tests, includes the kv and Vercel-entry suites
```

Three test files in particular cover this document:
`test/vercel-entry.test.js` (the function entry point, static allowlist, order
round-trip, rewritten-path handling) and `test/kv-storage.test.js` (kv backend
against a stand-in Upstash API, seeding, stock decrement, failure surfacing).
