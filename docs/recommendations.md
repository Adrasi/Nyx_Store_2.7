# Nyx Store 3.0 — Recommended Changes

**Reviewed:** branch `arena/07bdc8bf-nyx-store-2-7` @ `15018eb` · 2026-12-25
**Method:** read every source file, then ran `node server.js` locally and probed each endpoint with `curl` to confirm behaviour. Each P0 item below was reproduced; the evidence is quoted.

**Status (updated 2026-12-25, second pass):** the P0 backend rewrite has landed. #1 (open API), #2 (client-trusted payments — server-side verification **and** a signed Paystack webhook), #4 (shared cart), #7 (stock), #11 (receipt IDOR), #12 (order enumeration), #13, #14, #15, #17, #19 and #21 are **fixed**. #5 (auth) is resolved differently: accounts were removed in favour of guest checkout + per-order access tokens, and re-added later only if a buyer needs them. #3 (XSS), #6 (free delivery), #16 (tests, not CI) and #22 (cart drawer ARIA) were fixed in the first pass. Still open: promo rules (#9), CI/lint (#16 remainder), CSP (#18), the Sheets retry queue (#20), and docs/claims (#23 — now largely accurate). See **Update — API rewrite** at the end of this document.

---

## TL;DR

The storefront itself is in good shape — clean rendering, sensible UX, XSS-aware escaping in most places, and the ops-kit is genuinely valuable. **The backend is the problem.** `server.js` mounts a raw `json-server` router over the demo database (then `data.json`, now `db.json`), which makes the entire database an open, unauthenticated CRUD API. Worse, the two flows that matter commercially — money and identity — are decided in the browser and trusted by the server.

That is fine for a demo. It is not safe for a store that advertises Paystack checkout, customer accounts, and delivery addresses. **I would not put a real customer, a real naira, or a real phone number into this deployment until P0 is closed.**

---

## P0 — Blockers before real traffic

### 1. ✅ FIXED — The API is an open database to the internet

`server.js:6` — `jsonServer.router('data.json')` with no auth gives anonymous visitors full `GET/POST/PUT/PATCH/DELETE` on `products`, `cart`, `orders`, and `users`. The static-file blocklist protects `data.json` on disk and does nothing about the API.

Reproduced:

```
$ curl localhost:3000/users
[{"id":"1","name":"Demo Customer","email":"demo@nyxstore.example",
  "passwordHash":"a5273e6144ccc43bb7a8dd06ec612825591fcb737e00fb03c8f224240f29096c", ...}]

$ curl -X PATCH localhost:3000/users/1 -d '{"passwordHash":"deadbeef"}'
{"id":"1", ... "passwordHash":"deadbeef"}                      # account takeover, no auth

$ curl -X DELETE localhost:3000/products/8
200                                                            # anyone can delete inventory

$ curl localhost:3000/orders
[...every customer's name, phone, street address, city...]      # bulk PII export
```

**Recommendation:** replace the json-server router with a thin Express router of explicit endpoints:

| Endpoint | Access |
|---|---|
| `GET /api/products`, `GET /api/products/:id` | public, read-only, whitelisted fields |
| `POST /api/orders` | creates order server-side (see #2) |
| `GET /api/me/orders`, `GET /api/orders/:id` | owner-only (session check) |
| `/api/users/*` | never exposed; internal only |
| `PATCH /api/products/:id` | admin token only, stock via order handler |

If you must ship before that rewrite, mount json-server read-only (`server.use(jsonServer.router(...))` behind a middleware that 405s every non-`GET`, and 404s `/users` and `/orders`), so the demo still works while writes go through explicit routes.

---

### 2. ✅ FIXED (verification) — Payments are client-trusted and never verified

`checkout.js:165-205` computes `subtotal`, `discount`, `deliveryFee`, `total`, then POSTs the finished order with `paymentStatus: 'paid'` straight after the Paystack popup callback. Nothing on the server checks the amount, the reference, or the signature, and `PAYSTACK_SECRET_KEY` in `.env.example` is read by no code.

Reproduced:

```
$ curl -X POST localhost:3000/orders -d '{"paymentStatus":"paid","paymentMethod":"Paystack",
    "total":1,"items":[{"name":"Headphones","price":85000,"quantity":1}],"reference":"fake_ref_1234"}'
201 Created
```

So an attacker can (a) forge a paid order for ₦1 against ₦85,000 of goods, (b) rewrite the DOM before the popup so Paystack charges ₦1, (c) replay any reference, or (d) simply not pay and keep `paymentStatus:"paid"`. Pay-on-Delivery and WhatsApp orders are equally forgeable but that's expected; **card orders are the ones you cannot afford to trust.**

**Recommendation:**
1. `POST /api/orders` takes *only* `{ items: [{productId, quantity}], promoCode, customer }`. The server prices lines from the products table, applies the promo rule, computes delivery, and ignores any client-supplied totals.
2. Server calls Paystack `POST /transaction/initialize` with the server-computed amount and returns `authorization_url` / reference.
3. Add `POST /webhooks/paystack` that verifies `x-paystack-signature` with HMAC-SHA512 of the raw body + `PAYSTACK_SECRET_KEY`, then flips the order to `paid`. Verify `amount` and `currency` against the stored order.
4. Treat the popup `onSuccess` as UX only: it should show "confirming payment…" and poll `GET /api/orders/:id` until the webhook lands.
5. Keep the existing reconciliation engine as the daily safety net — it's the right tool for WhatsApp/bank-transfer orders.

---

### 3. ✅ FIXED — Stored XSS via cart item `id` (affects every visitor, not just the attacker)

`script.js:139`, `145`, `302-305` interpolate an escaped id into an **inline** handler:

```js
onclick="changeQty('${escapeHtml(cartItem.id)}', -1)"
```

`escapeHtml` turns `'` into `&#39;`. The HTML parser decodes entities *before* the JS parser sees the attribute, so the quote comes back and breaks out of the string. Since cart writes are open (P0.1), any anonymous visitor can plant the payload, and because the cart is global (P0.4) it renders on every browser that loads the store.

**Resolved:** every inline handler in `script.js` is now a `data-action` trigger resolved by one delegated click listener; ids ride in `data-*` attributes where entity decoding is harmless. `test/markup-safety.test.js` fails the build if interpolated inline handlers reappear. CSP is still outstanding (see #18/#22).

Reproduced:

```
$ curl -X POST localhost:3000/cart -d '{"id":"x1'"'"');alert(document.domain);//","productId":"1",...}'
201 Created
$ curl localhost:3000/cart
[{"id":"x1');alert(document.domain);//", ...}]        → runs on storefront render
```

**Recommendation:** never build handlers by string concatenation. Use the pattern already present for products (`data-product-id` + `addToCart(this.dataset.productId)`):

```html
<button data-cart-id="${escapeHtml(x.id)}" data-delta="-1" class="js-qty">−</button>
```
```js
document.addEventListener('click', e => {
  const btn = e.target.closest('.js-qty');
  if (btn) changeQty(btn.dataset.cartId, Number(btn.dataset.delta));
});
```

Also: `escapeHtml` is an HTML-*text* escaper; for any future JS/JSON context use `JSON.stringify`. And add a CSP (`script-src 'self'; object-src 'none'; base-uri 'none'`) as a second layer — it would have neutered this bug, and it needs a nonce or hash for the small inline theme script in each page's `<head>`.

---

### 4. ✅ FIXED — One global shopping cart shared by all visitors

`data.json` has a single `cart` array; `script.js:54` and `checkout.js:75` both `GET /cart`. My `curl` POST appeared in the cart of every other browser hitting the instance, and `saveOrder` deletes cart rows by id — so one shopper's checkout empties another shopper's cart, and one shopper sees another's items and totals.

**Recommendation:** for a storefront of this size, keep the cart in the browser (`localStorage`, versioned key) and send only `{productId, quantity}` to the server at checkout, where it's re-priced. That removes the shared-state class of bug entirely and halves the API surface. If you want server carts, key them by authenticated user id or an httpOnly session id and never expose `GET /cart` without that key.

---

### 5. ✅ RESOLVED BY REMOVAL — Authentication is demo-grade: unsalted SHA-256, hashed in the browser, forgeable session

`auth.js:34-45` hashes the password with plain SHA-256 in the browser; `auth.js:46` asks the API for the user record by email (so the hash travels to the client); `auth.js:57` stores `{id,name,email}` in `localStorage` and every page treats that as a session (`getCurrentUser()`), so "logged in" is a value the user can type into devtools. Combined with #1 the hash is also readable by anyone.

**Recommendation:** one server auth module — `POST /api/auth/signup|login|logout`, `argon2`/`bcrypt` (`cost ≥ 10`) hashed server-side, an httpOnly + `SameSite=Lax` + `Secure` session cookie (or short-lived JWT in an httpOnly cookie), generic "invalid email or password" errors, and per-IP rate limits on login/signup. Passwords must never leave the server as a hash, and the client should never compute them.

---

## P1 — Correctness and money bugs

### 6. ✅ FIXED — "Free delivery over ₦100,000" is configured but never implemented
`config.js:26` declares `freeThreshold: 100000`; `checkout.js:3` uses only `flatFee`, and `script.js`'s Quick WhatsApp draft does too. So the site's settings promise something the code never charges. Shipping an advertised-but-unimplemented discount is a complaints/chargeback generator.

**Resolved:** `pricing.js` exposes `deliveryFee()`/`computeTotals()`; checkout, the Quick WhatsApp draft, and `whatsapp-checkout.js` all consume it, the summary row shows **FREE**, and `test/pricing.test.js` locks the threshold semantics (inclusive, configurable, zero on an empty cart).

```js
// one helper, used by checkout, quick-WA draft, and the order handler
const deliveryFee = (subtotal >= cfg.delivery.freeThreshold) ? 0 : cfg.delivery.flatFee;
```

### 7. ✅ FIXED — No stock validation at checkout, and the decrement is racy
`checkout.js:213-232` reads products, computes an absolute `stock - quantity`, and PATCHes it best-effort with errors swallowed. Two buyers can both buy the last unit; a cart that sat open while stock dropped still checks out; `render()` never re-validates against `/products`. README claims "stock validation" — today it's only an add-to-cart hint.

**Recommendation:** validate and decrement inside the order-creation transaction (server-side, with a version/`WHERE stock >= qty` guard), return `409` with the offending lines, and re-check availability when the checkout page loads and before opening the popup.

### 8. Totals are computed in four places and disagree
`checkout.js` (`render`, `saveOrder`), `script.js` (Quick WhatsApp draft), and `whatsapp-checkout.js` (`buildWhatsAppMessage`) each re-derive totals; the quick-WA draft ignores promos and the free-delivery threshold. Extract a single `computeTotals({items, promoCode}, cfg)` used by every surface and mirrored exactly on the server.

### 9. Promo codes are a client-side lookup with no rules
`checkout.js:5-8` — two hardcoded rates, no expiry, no per-customer limit, `WELCOME15` reusable forever, and the discount isn't validated server-side (client sends it). If promos are a real feature, move them to a table (`code, rate, expiresAt, maxUses, minSubtotal, active`) with an atomic "claim" at order creation; otherwise keep them clearly labelled demo-only.

### 10. Order IDs collide and are guessable
`generateWhatsAppOrderId` (`whatsapp-checkout.js`) uses `Math.random()` with a 4-digit suffix (~9,000 values/day) — collisions are likely at modest volume, and ids are sequential/guessable elsewhere (`sample-order-1`, json-server floats). It's also used for card and POD orders, so the prefix is misleading. Use `crypto.randomUUID()`-backed short ids, enforce uniqueness in the order handler, and pick the prefix per channel (`CARD`/`WA`/`POD`).

### 11. ✅ FIXED — `success.html` renders any order id it's given (IDOR)
`success.js` fetches `?orderId=` unauthenticated and prints items, total, and greeting. Once P0.1 is fixed, gate it on ownership; until then it's one more bulk-PII path.

### 12. ✅ FIXED — Orders page downloads every order and filters in the browser
`orders.html:65` — `GET /orders` then `.filter(...)`. Every visitor's addresses and phones cross the wire to every logged-in user. Add `GET /api/me/orders` server-side.

### 13. ✅ FIXED — `API_URL` silently points production builds at the demo backend
`config.js:6-18`: anything that isn't `localhost`/`127.0.0.1` gets `https://nyx-store-api.onrender.com` — including Render previews, LAN testing, and any fork. Since `server.js` serves the static files itself, the correct default is same-origin:

```js
var API_URL = (new URLSearchParams(location.search).get('api') || '').replace(/\/$/, '');
// relative fetches; optional ?api= override for split deployments
```

**Resolved:** implemented as described, plus a `window.NYX_API_URL` override and a `file://` → `localhost:3000` fallback for opening pages from disk. A regression test forbids hardcoded hosts and demo deployment URLs.

---

## P2 — Robustness, ops, and DX

14. ✅ **FIXED — `express` is used but not declared.** `server.js` requires `express`; `package.json` doesn't list it (it resolves transitively via json-server). Declare it, and add `helmet`, `express-rate-limit`, and a restrictive `cors` while you're there.
15. ✅ **FIXED — Two known CVEs right now.** `npm audit` on a fresh install reports 1 high (`body-parser` trailing-bytes DoS) and 1 moderate (`qs`), both via `json-server@0.17.4` — a deprecated line. Upgrade to json-server 1.x, or better, drop it per #1, then run `npm audit` in CI.
16. **No tests, lint, or CI.** `api/reconcile-csv.js` is a pure function and the highest-value thing to lock down: exact-ref match, narration match, phone+amount tolerance, underpay, used-ref reuse, unmatched credit, phone normalisation (last 10 digits). ~80 lines with `node:test`, plus `npm test` and a GitHub Actions workflow. Add Prettier + ESLint (`no-implied-eval`, `no-unsanitized` rules would have caught #3).
17. ✅ **FIXED — `data.json` is both seed data and the live database, committed to git.** Every local click dirties the working tree (I had to `git checkout data.json` after probing), and demo records ship with the code. Split into `db.seed.json` (tracked) and `db.json` (gitignored, created by `npm run db:reset`).
18. **Static exposure is a blocklist, not an allowlist.** `server.js:12` blocks known-sensitive paths; add a new `*.md` or `db.json` later and it's served. Scope `defaults({ static: './public' })` to an explicit public directory, or move the HTML/JS/CSS into `public/` and serve only that.
19. ✅ **FIXED — `/reconcile-preview` is unauthenticated and unbounded** (`server.js:26`). Cap `orders`/`csvTransactions` length (say 5k rows), validate the shape, and put it behind the ops credential — otherwise it's a free CPU-burn endpoint on a small instance.
20. **The Sheets mirror can silently lose orders.** `mirrorOrderToSheets` posts to a public Apps Script URL, swallows every failure (`catch` → `false`, nobody reads it), has no retry and no dedupe key, and awaits *before* the redirect so a slow webhook delays the buyer past `success.html`. Make the Apps Script handler idempotent on `Order_ID`, send `orderCode` (already in the payload — good), fire-and-forget with an `AbortController` timeout, and queue failures for replay.
21. ✅ **FIXED — `.env.example` advertises secrets nothing reads.** `PAYSTACK_SECRET_KEY` and `SHEETS_WEBHOOK_URL` are unused; a buyer will assume they're wired. Implement them (#2) or delete them and say so.
22. **Accessibility pass.** The cart drawer is a `<div>` with no `role="dialog"`, no Escape handler, no focus trap, and `aria-hidden` isn't managed; the toast isn't `aria-live="polite"`; the cart quantity/remove buttons are ~32px (below the 44px tap target on mobile); the duplicated inline theme script in every `<head>` would be cleaner as `theme-init.js` (and makes a CSP nonce easier). Product images use `alt` and the theme button has `aria-label` — keep that up.
23. **Docs overstate readiness.** README claims "XSS-safe rendering" and "stock validation"; `BUYER_HANDOFF.md` correctly parks payments/DB hardening as future work, which contradicts the storefront's "secure checkout every time" hero copy. Fix the two bugs or soften the copy — a buyer will test these first.

---

## Suggested sequence

| When | Work | Closes |
|---|---|---|
| Day 1 (~half day) | XSS → event delegation; free-delivery helper; relative `API_URL`; `data.json` split; `express` declared | #3, #6, #13, #14, #17 |
| Week 1 | Thin Express API: public read-only products, server-priced `POST /orders`, owner-only reads, no `/users` | #1, #4, #7, #11, #12 |
| Week 2 | Real auth (argon2 + httpOnly cookie) and Paystack initialize + signed webhook | #2, #5, #9, #10 |
| Then | Tests + CI for `reconcile-csv.js`, helmet/CSP, rate limits, a11y pass, doc claims | #15, #16, #18-23 |

## What I'd keep as-is

The escaping discipline in `renderProducts`/`renderCart`/`success.js` (correct once #3 is fixed), the optimistic-UI `pendingCartIds` pattern, `reconcile-csv.js`'s match precedence plus its `UNMATCHED_CREDIT` second pass, the ops-kit house rules (read-and-stage only, approval gates, no hallucinated payments — genuinely good guardrails), and the intent behind the static-file blocklist and `/health`.


---

## Update — API rewrite (2026-12-25)

The demo `json-server` router was replaced with an explicit Express API. What exists now:

| Concern | Implementation |
|---|---|
| Catalogue | `GET /api/products` — public, read-only, storefront fields only (internal ops columns dropped) |
| Orders | `POST /api/orders` — accepts `{items:[{productId,quantity}], customer, promoCode?, paymentMethod}`; prices from the catalogue via the shared `pricing.js`; validates + decrements stock inside one serialized transaction (`api/db.js`); always creates `pending`; returns `{order, accessToken}` (token never included inside the order) |
| Receipts | `GET /api/orders/:id?token=…` — 404 unless the token matches (timing-safe compare); "My Orders" keeps tokens in `localStorage` |
| Card payments | `POST /api/payments/verify` (buyer returns to the tab) and `POST /api/payments/paystack/webhook` (buyer never returns). Both go through one state transition, `settlePaymentIn()`. The webhook verifies the `x-paystack-signature` HMAC-SHA512 against the **raw** body, is idempotent on replay, checks amount + currency, and acknowledges unhandled events so Paystack stops retrying |
| Cart | Browser-only (`storage.js`, `localStorage`); `/cart` deleted |
| Accounts | Removed (`auth.js`, login/signup/account pages); guest checkout + token receipts. Re-add with real sessions later if a buyer needs them |
| Static hosting | Allowlist (`PUBLIC_FILES`) — databases, env, server sources, markdown are unreachable |
| Hardening | JSON body limit, per-IP rate limits on order creation/verification, `nosniff`/`X-Frame-Options`/`Referrer-Policy`, `x-powered-by` disabled |
| Dependencies | `json-server` removed; runtime dependency is `express` only; `npm audit` → 0 |

**Tests added:** `test/webhook.test.js` (7 cases: unsigned/badly-signed rejection, settlement, replay, underpayment, non-NGN, unknown reference, unconfigured key) and `test/api.test.js` (11 cases: forged prices/status ignored, promo + free delivery server-side, atomic stock, over-stock 409 with details, receipt token enforcement, old CRUD surface gone, static allowlist, unconfigured card verification, reconcile payload caps) plus a markup-safety guard that `checkout.js` never posts prices or payment status.

**Still open from this document:** the Paystack **webhook** (#2), promo rules/limits (#9), a Sheets retry queue (#20), CI + lint (#16), strict CSP (#18), and the doc claims in #23 (mostly now accurate — see [sales-readiness.md](./sales-readiness.md#3-what-this-branch-changed-and-how-its-proven)).
