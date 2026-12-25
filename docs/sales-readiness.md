# Selling Nyx Store 3.0 — Readiness Pack

This is the document to read *before* you list the project. It separates three things that are easy to blur when you're close to your own work:

1. what the package genuinely delivers today,
2. what a buyer will discover in their first hour (and how they'll feel about it),
3. the honest disclosure that protects you from refunds, chargebacks, and "you sold me something broken".

Companion documents: [BUYER_HANDOFF.md](../BUYER_HANDOFF.md) (architecture + endpoints), [recommendations.md](./recommendations.md) (full engineering review), [the original review](./recommendations.md#p0--blockers-before-real-traffic) for how this started.

---

## 1. What you are actually selling

- **A complete storefront** — catalogue, search/filter/sort, cart drawer, dark mode, three checkout paths, receipts, order history.
- **A server-authoritative orders API** — the browser posts `productId` + `quantity`; the server prices the order, applies promos and the free-delivery threshold, validates and decrements stock in one serialized transaction, and always creates orders as `pending`. Card payments are verified server-side against Paystack, and a signature-checked **webhook** settles orders when the customer pays and never returns to the tab. **A browser cannot forge a paid order or choose its own price.**
- **Token-based receipts instead of accounts** — every order returns a 48-character access token; `GET /api/orders/:id` returns 404 without it. No login required, no order enumeration.
- **A per-browser cart** — `localStorage`, so no shopper can see or empty anyone else's cart, and `/cart` no longer exists as an API.
- **A shared pricing engine** (`pricing.js`) — literally the same module on both sides, so displayed and charged totals cannot drift.
- **A working WhatsApp-commerce flow** — `WA-YYYYMMDD-XXXX` order IDs, pre-filled `wa.me` deep links, and a 16-column Sheets row builder matching the tracker schema. For a Nigerian SME selling on WhatsApp, this is the actual value.
- **An operations kit** — CSV reconciliation (three-tier matching, partial-payment hints), Apps Script template, abandoned-cart recovery sequence, agent prompts with sane guardrails.
- **A tested, documented codebase** — 43 tests (`npm test`) covering pricing, the orders API, payment settlement (including webhook signatures, replay and underpayment), reconciliation and markup safety; allowlisted static hosting; rate limits; security headers.

What is *not* included: customer accounts and an admin dashboard. Both are deliberate, stated boundaries — not accidents (see §4).

---

## 2. The buyer's first hour

| What they try | What happens now | Reads as |
|---|---|---|
| `npm install && npm start`, click around, add to cart, check out with Pay-on-Delivery | Works on first run; order created and receipt shown | ✅ "It actually works" |
| Change store name, delivery fee, threshold, WhatsApp number in `config.js` | All applied, including free delivery | ✅ "Configurable without reading code" |
| `npm test` | 43 tests, all green | ✅ "It's maintained" |
| Add ₦150,000 of goods | Delivery shows **FREE**, server charges the same | ✅ "Details are handled" |
| Devtools → Network on checkout | Only `productId` + `quantity` are posted; the response carries server-computed totals | ✅ "Prices are enforced server-side" |
| Try `curl /users`, `/orders`, `PATCH /products/1`, `/db.json` | 404 — those endpoints no longer exist; static hosting is an allowlist | ✅ "It doesn't leak its own database" |
| Open a receipt URL without the token | 404 | ✅ "Receipt links are private" |
| Ask "where are orders stored?" | `db.json` on the server, atomic writes, gitignored | ⚠️ "Fine for a pilot, not for scale" (documented, with the upgrade seam) |
| Ask "can customers log in / is there an admin?" | Not included; guest checkout + token receipts are the model | ⚠️ "Deliberate, they told me" (documented) |
| Take a card payment with a real secret key, then close the tab before returning | The signed webhook settles the order server-side; the receipt shows `paid` when reopened | ✅ "Payments reconcile themselves" |

Every ✅ row above is something a buyer can verify in their first hour, and together they win the sale. The two ⚠️ rows are honest boundaries — disclosed in the listing, in the README, and here.

---

## 3. What this branch changed (and how it's proven)

Everything below was a live defect in the original build, is now fixed, and is covered by a test or a reproducible check.

| Fix | Proof |
|---|---|
| **Open database API removed** — `/users` leaked password hashes, `/orders` exported all customer PII, `PATCH /users/:id` allowed account takeover, `DELETE /products/:id` destroyed inventory | `test/api.test.js`: "the previous open CRUD surface is gone"; reproduced with `curl` against the old build |
| **Server-authoritative pricing** — client-sent prices, totals, discounts and `paymentStatus` are ignored | `test/api.test.js`: "client-supplied prices, totals and payment status are ignored" |
| **Card payments verified server-side** — `POST /api/payments/verify` calls Paystack with the secret key and checks amount + currency before marking paid; returns 503 (order stays pending) when unconfigured | `test/api.test.js`: "card verification is refused while no secret key is configured" |
| **Stock validated and decremented atomically** — over-stock orders get 409 with per-line details and change nothing | `test/api.test.js`: "over-stock orders are rejected…"; "stock is decremented…" |
| **Receipts require their token** — no ids, no enumeration, no PII without ownership | `test/api.test.js`: "a receipt is unreadable without its access token" |
| **Cart is per-browser** — removed the single global `/cart` array that every visitor shared | `storage.js`; cart no longer appears in the API at all |
| **Stored XSS through cart/product ids** — data attributes + one delegated listener instead of interpolated inline handlers | `test/markup-safety.test.js`; `scripts/verify-markup.js` renders a poisoned product id in jsdom → 0 inline handlers, no execution |
| **Static hosting is an allowlist** — `db.json`, `.env`, server sources, `package.json`, markdown can't be served | `test/api.test.js`: "static hosting refuses databases, source files and env files" |
| **Free-delivery threshold implemented** — configured but previously never charged | `test/pricing.test.js` |
| **Totals agreed everywhere** — storefront Quick-WhatsApp, checkout, WhatsApp message all call `pricing.computeTotals` | `test/pricing.test.js`; server uses the same module |
| **`API_URL` no longer defaults to a demo deployment** on non-localhost hosts | `test/markup-safety.test.js` |
| **`data.json` no longer doubles as seed + live DB in git** | `db.seed.json` tracked, `db.json` gitignored, `npm run db:reset` |
| **Dependencies reduced to Express only** — `json-server` and its two CVEs removed | `npm audit` → 0 vulnerabilities |
| **Reconciler now flags partial transfers** instead of reporting them as never-paid | `test/reconcile-csv.test.js` |
| **Paystack webhook** — `charge.success` settles the order even if the buyer never returns; HMAC-SHA512 signature checked against the raw body, idempotent on replay, amount and currency verified, unhandled events acknowledged | `test/webhook.test.js` (7 cases: unsigned/badly-signed rejected, settlement, replay `ALREADY_PAID`, underpayment stays pending, non-NGN stays pending, unknown reference ignored, 503 without a key) + a live signed delivery against a running server |
| A11y basics on the cart drawer (Escape, ARIA, focus, 44px targets) + `aria-live` toast | manual review |

---

## 4. What is still outside this build — say this in the listing

1. **Accounts and an admin dashboard.** Guest checkout + token receipts is the shipped model. Buyers who need logins should add their own auth; the ownership check to preserve is `tokenMatches()` in `lib/orders.js`.
2. **Webhook registration is a deployment step.** The endpoint ships and is tested, but it only fires once the buyer sets `https://THEIR_DOMAIN/api/payments/paystack/webhook` in the Paystack dashboard. Until then, card confirmation falls back to the verify-on-return path. Say this in the setup notes — it's a five-minute step that buyers forget.
3. **A real database.** `lib/db.js` is a JSON file with serialized, atomic writes. One process, one store, no horizontal scaling. The seam (`read` / `write` / `transaction` in `lib/db.js`) already has two backends — JSON file and kv — and is designed for swapping in Postgres/Supabase without touching routes. See `docs/deployment-vercel.md`. Do not promise concurrent-write performance.
4. **Promo codes are hardcoded rates** (`NYX10`, `WELCOME15`) in `pricing.js`. They *are* enforced server-side, but there is no expiry, usage cap, or per-customer limit. Advertising them as a marketing system would be wrong.
5. **The Sheets mirror is best-effort.** A public Apps Script URL with no retry; failures are logged and dropped. Fine for a mirror, not a source of truth — the API is the source of truth.
6. **No CSP, no CI.** Security headers, rate limits, and an allowlist are in place; a strict CSP needs the inline theme/script snippets externalised, and GitHub Actions is still to be added ([recommendations](./recommendations.md) #16, #18).

---

## 5. Disclosure you can paste into the listing

> **Scope of this package.** Nyx Store 3.0 is a working storefront and operations kit with a server-authoritative orders API. The browser cannot set prices, totals, stock, or payment status; card payments are verified server-side through Paystack; receipts are protected by per-order access tokens; the static host serves only an allowlisted set of files. 36 automated tests cover pricing, the orders API, reconciliation, and markup safety (`npm test`).
>
> **Requires your keys.** Card payments need `PAYSTACK_SECRET_KEY` in `.env`, and the webhook URL registered in your Paystack dashboard (`/api/payments/paystack/webhook`). Without them the storefront still sells via WhatsApp and Pay-on-Delivery, and card orders remain `pending`.
>
> **Not included:** customer accounts, an admin dashboard, and a production database (this build uses a single-file JSON store with atomic writes on one server process). `docs/recommendations.md` lists the migration path and priorities.
>
> **Demo data:** one sample product catalogue and one sample order ship in `db.seed.json`. Remove the sample order before going public.

Two market-specific notes, since this is aimed at Nigerian SMEs:

- **NDPR.** You are collecting names, phone numbers, and delivery addresses. This build no longer serves that data to unauthenticated requests, but production use still needs a privacy notice, a retention policy, and a database you control. "NDPR-aware data handling" is a legitimate differentiator — just make sure the claim stays true as the buyer scales.
- **Paystack terms.** Server-side verification is now implemented; the remaining gap for merchant review at volume is webhook handling. Don't advertise "zero-touch card reconciliation" until it exists.

---

## 6. Packaging checklist before you list

**Repo hygiene**
- [ ] `db.json` gitignored, `db.seed.json` tracked (done)
- [ ] No real keys or phone numbers: grep for `pk_live`, `sk_live`, `234[0-9]{10}`
- [ ] Demo order in `db.seed.json` either clearly labelled or removed
- [ ] `LICENSE` chosen and added ([licensing.md](./licensing.md) has a draft)
- [ ] `npm audit` clean (currently 0 vulnerabilities)
- [ ] Screenshots: storefront (light + dark), checkout with promo + FREE delivery, WhatsApp pre-filled message, receipt, My Orders, reconciliation output, `npm test` green
- [ ] 60–90 second screen recording — this sells better than any feature list

**Demo deployment (optional)**
- [ ] Set a *test* Paystack secret key and register the webhook (or leave card payments in test mode)
- [ ] `/health` reachable; `curl -I /db.json` → 404; `curl -I /users` → 404
- [ ] Place a test order and confirm the receipt opens (and that the URL without a token does not)

**Docs to ship:** `README.md`, `BUYER_HANDOFF.md`, `docs/sales-readiness.md` (this file), `docs/recommendations.md`.

---

## 7. Pricing and licensing — the decisions left to you

| Offer | What the buyer gets | Your risk |
|---|---|---|
| **Pilot-ready template** (sellable now) | Everything in §1 — including verified payments and the settling webhook — with the boundaries in §4 disclosed. They supply keys, hosting, and Paystack. | Low. This is the honest price point today. |
| **Template + launch service** | Above, plus you deploy it, wire Paystack/Sheets, load their catalogue, run one reconciliation cycle | Medium: support burden. Fixed scope, fixed price, 2-week window. |
| **"Production-ready store"** | Needs the database swap (and accounts, if promised) — the §8 list | Medium: mostly infrastructure, not code. Don't advertise "scales to thousands of orders/day" until then. |

**Licensing options to choose between** (state the choice in the repo and the listing). A ready-to-edit single-site licence — the recommendation for a first sale — is in **[licensing.md](./licensing.md)**; paste-ready listing copy, pricing anchors, a screenshot shot list and a first-week plan are in **[listing-copy.md](./listing-copy.md).**
- *Single-site commercial licence* — one store, no resale. Standard for template sales.
- *Multi-site licence* — for agencies deploying repeatedly; price per seat.
- *Extended/white-label* — buyer may resell as part of their service; cap support.
- *No licence, public repo* — only if you're selling a service, not the code.

**Terms worth writing down:** no warranty of fitness; support window (e.g. 30 days); buyer owns their deployment and keys; pointer to §4. Four sentences that prevent most disputes.

**Commercial note:** the reconciliation engine and ops kit are what distinguish this from a free Tailwind template. Price on operations value ("reconcile transfers automatically, recover abandoned carts"), not on page count.

---

## 8. Recommended order of work from here

1. **Now** — this branch is a coherent, sellable pilot: money path closed end to end (server pricing → verified payment → signed webhook). Add `LICENSE`, screenshots, and the §5 disclosure.
2. **Before marketing to higher-volume buyers** — swap `lib/db.js` for Postgres. That is the remaining single-instance limit; the payment path no longer has a "pending forever" gap.
3. **If you sell to agencies** — optional accounts (session cookie + `bcrypt`/`argon2`) so receipts follow the customer across devices; keep the token check as defence in depth.
4. **Housekeeping** — GitHub Actions running `npm test` + `npm audit`, strict CSP, and the remaining [recommendations](./recommendations.md) P2 items.

If you skip step 2, sell it as a **pilot-ready storefront**, price it accordingly, and keep §4 in the listing. That is an honest, defensible product — and now it is one you can demo without flinching.
