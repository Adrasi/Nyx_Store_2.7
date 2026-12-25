# Deploying Nyx Store to Vercel

Nyx Store is a small Express app with four HTML pages. It runs unchanged on a
Node host (VPS, Render, Railway, Docker) and, since 3.1.1, as a single Vercel
function with the browser assets served from the CDN.

This document covers both, and is honest about the one thing Vercel cannot give
you for free: a writable disk.

## 0. Current deployment

| | |
| --- | --- |
| Project | `nyx-store` (team *Muhammad's projects*) |
| Project ID | `prj_E6vZWf8ALIVQne0dbaAXrER52wOO` |
| Branch deployed | `arena/07bdc8bf-nyx-store-2-7` |
| Production URL | `https://nyx-store-liard.vercel.app` (also `nyx-store-muhammads-projects-fb408f69.vercel.app`) |
| Framework preset | none ("Other"), output directory `public` |
| Storage today | file backend at `/tmp/nyx/db.json` — **ephemeral**; see section 3 |
| Card payments | unset (`PAYSTACK_SECRET_KEY` missing) → verify returns `503`, orders stay `pending` |

**Status: paused (2026-12-25).** The project was paused after the first
successful build, so none of its URLs serve traffic right now — the last
production deployment (`dpl_D6ykM9MECLeNgFVWJ42UTTbn9D81`, commit `aaf45ea`) is
still there and comes straight back on resume.

Resume with **Project → ⋯ → Resume** in the dashboard, or `PATCH /v9/projects`
with `paused: false`. Before the store is genuinely live you still need section
4: the team's Vercel Authentication gate answers every `*.vercel.app` URL with a
login page. That gate was never lifted, so the runtime was verified locally (53
tests, including `test/vercel-entry.test.js`, which drives the function handler
exactly as Vercel does) but not through the deployed URL.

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

Three traps, all hit during the first deploy of this repository:

1. **The project must not have a framework preset.** Vercel auto-detected "node"
   from a root-level `server.js` and then either adopted that file as the whole
   deployment ("Build complete — Using server.js as the root entrypoint") or
   failed with `No entrypoint found`. A "node" project also cannot be converted
   back through the API. The repository therefore avoids every signal the Node
   preset looks for (`server.js`, `app.js`, `index.js`, `main.js` at the root or
   under `src/`, and `package.json`'s `main`): the entry point is
   `bin/server.js`. If you ever recreate the project, let Vercel detect it from
   this tree — it will land on "Other", which is what you want.
2. **Every file in `api/` is a public endpoint.** Server modules belong in
   `lib/`. A stray `api/orders.js` would answer `https://<domain>/api/orders.js`
   with its exports instead of your orders route.
3. **Deployment protection is on by default for the team.** A fresh project
   answers every `*.vercel.app` URL with "Log in to Vercel" until you either add
   a custom domain (exempt) or turn off **Settings → Deployment Protection →
   Vercel Authentication**. See section 4.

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
4. **Redeploy.** Vercel bakes environment variables into a deployment when it
   builds, so an existing deployment keeps running with the old (empty) set. Any
   push to the deployed branch — or **Deployments → ⋯ → Redeploy** — is enough.
   Confirm it took by checking `/health`: it reports `"storage":"kv"` once the
   kv backend is live, and `"storage":"file"` before that.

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

**Deployment protection:** the team's default is Vercel Authentication for every
deployment that is not on a custom domain, so `*.vercel.app` opens a Vercel login
wall instead of the storefront (title: "Protected Deployment"). Two ways to make
the store public:

1. **Add a custom domain** (section above). Custom domains are exempt from the
   gate, which is why a real storefront URL works even while the preview URLs
   stay locked.
2. **Turn the gate off for this project:** project → **Settings → Deployment
   Protection → Vercel Authentication** → disable, or set it to "Only Preview
   Deployments" if the plan offers that option.

Until one of those is done, `curl` and browsers will see the Vercel login page,
not the site. Nothing in the repository can change that; it is an account-level
setting.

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
