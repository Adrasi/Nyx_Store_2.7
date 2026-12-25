# Licensing — recommendation and draft terms

**Live licence:** [`/LICENSE`](../LICENSE) — filled for **Muhammad Salisu Ishaq** (contact: adramuhammad3@gmail.com), single-site, 30 days support. This document explains the reasoning, keeps the text you can reuse for future products, and covers the agency/white-label variants.

**Recommendation for a first sale: single-site commercial licence, one price, one product page, agency/multi-site quoted on request.**

Reasoning, in order of importance for a first-timer:

1. **It's the easiest thing to explain.** "One licence = one live store" is understood instantly; per-seat and revenue-share licences need a contract and a lawyer.
2. **It caps your support exposure.** One buyer, one deployment, one codebase — not five variations of it.
3. **It keeps the storefront simple.** One product, one price, instant download. Every extra tier is another decision a first-time buyer has to make, and hesitation kills $50 purchases.
4. **It leaves the agency door open.** You don't list a multi-site tier; you say "agencies: contact me" and quote per project. Agencies *will* ask — and a conversation is worth more to you right now than a checkout button.

---

## Draft licence (single-site)

> Replace the bracketed fields. Keep it short — long licences scare small buyers and don't add protection you can enforce anyway.

```
Nyx Store 3.0 — Commercial Licence (Single Site)
Version 1.0 — [DATE]

Copyright (c) [YEAR] [YOUR NAME / BUSINESS NAME]. All rights reserved.

1. WHAT YOU MAY DO
   On payment of the licence fee, you are granted a non-exclusive, non-transferable
   licence to:
   a) use, modify and deploy this software for ONE (1) live storefront that you own
      or operate for a single business;
   b) use it for one staging/preview deployment in addition to that live storefront;
   c) keep unlimited private copies for backup and development.

2. WHAT YOU MAY NOT DO
   a) resell, sublicense, rent, lease or distribute the software, in whole or in part,
      with or without modification;
   b) publish it (in whole or in substantial part) in a public repository, marketplace,
      course, or template bundle;
   c) use it to build a storefront that you then sell or hand over to another party as
      a deliverable, unless you have purchased a Multi-Site or Agency licence;
   d) remove or obscure this licence file.

3. THIRD-PARTY COMPONENTS
   The software depends on third-party packages (for example Express) that remain under
   their own licences. Demo product photography is hotlinked from Unsplash and is NOT
   licensed to you for commercial use — replace it with your own imagery before launch.

4. NO WARRANTY
   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED,
   INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
   PARTICULAR PURPOSE AND NON-INFRINGEMENT. THE AUTHOR IS NOT LIABLE FOR ANY CLAIM,
   DAMAGES OR OTHER LIABILITY ARISING FROM THE SOFTWARE OR ITS USE.

5. YOUR RESPONSIBILITIES
   You are responsible for: your hosting, domain and database; your Paystack account,
   API keys and webhook configuration; your compliance with applicable law, including
   data-protection law (e.g. NDPR) for the customer data your store collects; and
   testing the software before taking live orders.

6. SUPPORT AND UPDATES
   Includes [e.g. 30 days] of email support for installation questions and bug reports
   from [DATE]. It does not include custom feature development, design changes, hosting
   setup, or migration of your catalogue, unless separately agreed in writing.

7. REFUNDS
   Because this is a digital product delivered immediately, refunds are available within
   [e.g. 7 days] of purchase provided you have not deployed the software publicly or
   shared it with a third party. Refunds are not available after deployment.

8. TERMINATION
   This licence terminates automatically if you breach section 2. On termination you
   must stop using the software and delete all copies.

Governing law: [YOUR JURISDICTION, e.g. the Federal Republic of Nigeria].
Contact: [YOUR EMAIL]
```

**Notes on each clause, so you can defend it in a message:**
- §2(c) is the clause that makes agencies buy a second licence. Without it, one purchase serves ten clients.
- §3 matters more than it looks: hotlinked Unsplash photos are fine for a demo, and a buyer using them in a live store is a licensing problem you don't want to own. Say it twice — here and in the listing.
- §4 and §5 together are your real protection: not legal muscle, just clear expectations.
- §6 is where first-timers lose money. "30 days of email support for installation and bugs" is specific enough to point at when someone asks you to add wishlists for free.
- §7 matters because marketplaces often force a refund policy anyway; set one you can live with.

---

## The other two tiers (quote manually, don't build checkout for them)

| Tier | Wording to use | Suggested multiplier |
|---|---|---|
| **Multi-site / Agency** | "Same software, unlimited client deployments for your agency. Includes [X] months of updates. No resale as a template." | 3–5× the single-site price |
| **White-label / Extended** | "You may rebrand and resell it as part of your own service offering. Support capped at [X] hours; no obligation to provide updates." | 8–15× the single-site price |

Keep these as a one-line "Agencies and resellers: email me" in the listing. Every enquiry is a price-discovery conversation, and first-timers learn more from three of those than from a pricing page.

---

## Practical bits a first-timer forgets

- **The repo stays private.** Sell a ZIP or grant private-repo access per sale. A public repo is a free product with extra steps.
- **Put the licence in the repo** (`LICENSE`) *and* on the listing page. Buyers look for it before paying.
- **Record the sale**: invoice or marketplace receipt with the buyer's business name — that's the "one site" you're licensing.
- **Name your business before the first sale**, not after. Receiving payments personally complicates the paperwork later.
- **Don't sell to friends without written terms.** It is the fastest way to lose both the money and the friend. Send them the same listing link and licence everyone else gets.
