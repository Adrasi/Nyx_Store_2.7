# Listing Copy & First-Sale Plan

Everything here is written to be pasted into a marketplace listing (Selar, Paystack storefront, Gumroad, Lemon Squeezy) and edited for your voice. It matches what the code actually does as of this branch — every claim below is verifiable with `npm test` or a five-minute click-through.

---

## Title options

1. `Nyx Store — WhatsApp Commerce Storefront + Ops Kit (Node/Express)`
2. `Sell on WhatsApp without spreadsheets: storefront, checkout and reconciliation kit`
3. `Nigerian e-commerce starter: Paystack, WhatsApp orders, pay-on-delivery, CSV reconciliation`

Pick the one that names the buyer's problem, not the stack. For a first sale, option 2 or 3 outperforms option 1.

## One-liner (use in the marketplace card)

> A complete storefront for WhatsApp-first sellers: card, transfer, WhatsApp and pay-on-delivery checkout, server-side pricing, a signed Paystack webhook, and a reconciliation kit for the transfers you chase every evening.

## Long description (paste-ready)

```
WHY THIS EXISTS
Most small stores in Nigeria sell on WhatsApp and get paid by transfer. The hard
part is not the pretty storefront — it is knowing who has paid, who has not, and
what is left in stock. This package gives you both halves: a storefront customers
trust, and an operations kit that reconciles your bank/Paystack CSV against your
orders.

WHAT YOU GET
• Storefront — catalogue, search, category filters, sorting, dark mode, cart drawer.
• Three checkout paths — Paystack (card/transfer/USSD), Order via WhatsApp with a
  tracked order ID and a pre-filled chat, and Pay on Delivery.
• Server-authoritative pricing — the browser sends product IDs and quantities only.
  Prices, promo codes and delivery (including a free-delivery threshold) are computed
  on the server, so a customer cannot edit a total in devtools.
• Payments you can trust — card payments are verified against Paystack with your
  secret key, and a signature-checked webhook settles orders when a customer pays and
  closes the tab.
• Private receipts, no accounts needed — every order has its own access token, so
  receipt links are not guessable and customers do not have to register.
• Ops kit — a CSV reconciliation engine that matches transfers by reference,
  order ID in the narration, or phone + amount, flags partial transfers, and lists
  unclaimed credits; plus an Apps Script template that mirrors orders into a 5-tab
  Google Sheet, a 3-touch abandoned-cart sequence and agent-ready operations prompts.
• 43 automated tests, a handful of security basics (allowlisted static hosting, rate
  limits, security headers) and honest documentation.

WHAT IT IS NOT
This is a pilot-ready template, not a managed platform. It ships with a single-file
JSON database (fine for one store on one server), no customer accounts and no admin
dashboard. Card payments need your Paystack secret key and a webhook URL you register
in your dashboard. If you need a multi-region SaaS backend, this is the wrong product
— and I would rather you knew that before paying.

WHO IT IS FOR
• A store owner moving off WhatsApp-and-notes to a real catalogue.
• A freelancer/agency delivering a storefront for a client in a week, not a month.
• Developers who want a clean, tested reference for Paystack + WhatsApp commerce.

REQUIREMENTS
Node 20+, a host that can run a Node process (Render/Railway/VPS), a Paystack
account, and a WhatsApp Business number.
```

## What's included (for the "files" section)

- Full source: storefront pages, `pricing.js`, `storage.js`, Express API (`lib/`), Node entry point (`bin/server.js`)
- Test suite (`npm test`, 43 tests) and `npm run db:reset`
- `README.md`, `BUYER_HANDOFF.md` (endpoints + setup), `docs/sales-readiness.md` (scope/limitations), `docs/recommendations.md` (roadmap)
- Demo catalogue (SKU-101…108) and one sample order

## Requirements & disclosure box (keep this near the buy button)

> **You will need:** Node 20+, your own hosting, a Paystack account and secret key, and a WhatsApp Business number. Card payments only settle automatically once you register the webhook URL in your Paystack dashboard.
> **Not included:** customer accounts, admin dashboard, production database. This build stores orders in a single JSON file with atomic writes — fine for one store on one server; swap the storage layer for Postgres when you outgrow it.
> **Demo images are hotlinked from Unsplash** for preview purposes. Replace them with your own photography before launch. Brand names and product copy are placeholders.

## FAQ (paste under the description)

**Can I edit prices without touching code?** Prices live in the catalogue (`db.seed.json` / your database). Delivery fees, the free-delivery threshold, promo codes, currency and your WhatsApp number live in `config.js`.

**Does it work without Paystack?** Yes. WhatsApp and pay-on-delivery checkout work with no keys at all; card orders simply stay pending until you add your secret key.

**Can customers log in?** No — by design. Checkout is guest checkout, and each order carries its own private receipt link. Accounts are an optional extension.

**Will it handle thousands of orders a day?** Not as shipped. The storage layer is one JSON file on one process. It is designed to be swapped for Postgres without changing the routes — that is a documented upgrade, not a hidden limit.

**Do I get updates and support?** [30 days] of email support for installation and bug reports. See the licence for details.

**Is the licence per store?** One licence covers one live store plus a staging copy. Agencies delivering for multiple clients: email me.

---

## Pricing — starting anchors, not gospel

Treat these as the first number you say, then let conversations move it. For a first sale, being slightly underpriced and getting three testimonials beats being perfectly priced with none.

| Item | Local (NGN) starting anchor | International (USD) starting anchor |
|---|---|---|
| Template licence (single site) | ₦75,000 – ₦150,000 | $49 – $99 |
| Launch service (deploy, keys, webhook, catalogue load, one reconciliation cycle) | ₦150,000 – ₦350,000 | $250 – $600 |
| Agency/multi-site licence | 3–5× the template price | 3–5× |

Two rules that matter more than the numbers:

1. **First three buyers get a discount in exchange for a written testimonial and permission to name them.** That's the asset that raises your price for buyers four onwards.
2. **Never bundle unlimited customisation into the template price.** Scope the launch service in writing: what you deploy, how many products you load, how many revisions, what happens after.

---

## Where to sell

- **Selar** — NGN, local cards/transfers, instant file delivery, minimal setup. The shortest path for Nigerian buyers.
- **Paystack payment page / storefront** — you already speak this rail; good if you want the money to land in the same account as your store.
- **Gumroad or Lemon Squeezy** — for USD buyers and agencies. Lemon Squeezy acts as merchant of record, which simplifies tax but takes a bigger cut.
- **Direct + invoice** — fine for the first agency deal, once you have a licence file and a written scope.

Check the payout/KYC requirements before you publish; nothing kills momentum like a listing that can't pay out.

---

## Screenshot & video shot list

Take these from the running demo (test keys only — never screenshots with live keys visible):

1. Storefront, light and dark — hero + product grid.
2. Cart drawer open with two items.
3. Checkout summary showing a promo applied **and** `Delivery: FREE` (add ₦150,000 of goods).
4. Paystack popup open (test mode) — proves real integration.
5. Receipt page with the "payment unconfirmed / due on delivery" note — proves honesty, not just polish.
6. My Orders list.
7. `/api/products` in a browser tab — shows a real API, not a static mock.
8. Reconciliation output: a CSV of transfers vs orders with one `MATCHED`, one `UNDERPAID`, one `UNMATCHED_CREDIT`.
9. `npm test` output, green.
10. The Google Sheet with the 5 tabs (optional, strong for the ops-kit story).

**Video (60–90s), no voiceover needed:** add to cart → checkout with promo → Paystack test payment → receipt → open `/api/products` → run `npm test`. Caption the ops-kit with one sentence over the sheet. Buyers scroll videos; they don't read feature lists.

---

## First seven days (do this in order, not the reverse)

1. **Pick the licence** — single-site (`docs/licensing.md`), one price, no tiers on the page.
2. **Deploy a demo** with test keys, `curl -I /db.json` → 404, and a test order you can walk a buyer through. Keep the URL private-ish; it is a demo, not a funnel.
3. **Produce the assets** — the 10 screenshots and the 90-second video above.
4. **Publish one listing** with the copy here. One product, one price, one FAQ. Add the licence as a downloadable PDF.
5. **Talk to three people** before you advertise: two freelancers/agencies and one store owner. Ask what they'd pay and what's missing. Adjust the copy, not the code.
6. **Sell the first copy at the discount**, deliver it, and do the setup *with* them on a call — that call will teach you more about what to productise than a week of guessing.
7. **Write the testimonial down** and raise the price for buyer two.

## Five mistakes that cost first-timers the sale

1. **Building more features instead of finding the first buyer.** The code is done enough; the next bottleneck is distribution.
2. **Pricing the service at template prices.** Deployment, keys, catalogue loading and a reconciliation run are hours of work with a real support tail.
3. **Unlimited "small changes".** Every free tweak is a discount you didn't choose. Offer it as a paid add-on or a fixed-scope revision round.
4. **Selling without written scope or licence.** Especially to friends.
5. **Screenshotting a broken state.** Register the webhook and use test keys before you take pictures, so the card flow looks finished in the demo — that's the part buyers judge.
