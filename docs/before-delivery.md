# Before You Deliver — Packaging Checklist

Do this before sending the ZIP or granting repo access. It takes about fifteen minutes and prevents the two most embarrassing outcomes: shipping your own pricing notes, and shipping a project that doesn't run on a clean machine.

The last step is a real clean-copy test. Run it every time you change the code, not just the first time.

---

## 1. Fill in the licence (2 minutes)

Open `LICENSE` and replace:

| Placeholder | Replace with |
|---|---|
| `[LICENCE HOLDER]` | Your name or registered business name |
| `[EMAIL]` | The support email you will actually answer |

Confirm the terms match what you sold: the single-site licence covers **one live store plus one staging deployment**, includes **30 days** of installation/bug support, and offers refunds within **7 days** if it has not been deployed publicly. If you sold an agency/multi-site deal, use the separate terms described in [licensing.md](./licensing.md) — do not bend this file.

## 2. Build the archive (1 command)

The three seller documents are listed in `scripts/build-delivery.js`, so the archive is stripped for you:

```bash
npm run package:delivery        # → Nyx_Store_<version>_delivery.zip (~90 KB, ~60 files)
```

It excludes, and you should never hand over:

- [x] `docs/licensing.md` — your licence *templates* and pricing multipliers
- [x] `docs/listing-copy.md` — your listing copy, pricing anchors and launch plan
- [x] `docs/before-delivery.md` — this file
- [x] `db.json` — your local working database (with whatever test orders you placed)
- [x] `.env` — real keys
- [x] `node_modules/` — installed dependencies
- [x] `.git/` — your commit history, drafts and reverted work

Deliberately **kept**: `README.md`, `LICENSE`, `CHANGELOG.md`, `BUYER_HANDOFF.md`, `docs/sales-readiness.md`, `docs/recommendations.md`, `.github/` (so the buyer gets CI), the source, `test/`, and `db.seed.json`.

Sanity-check it yourself before sending — the archive should be tens of kilobytes and a few dozen files, not megabytes:

```bash
unzip -l Nyx_Store_*_delivery.zip | tail -3      # expect ~60 files, ~90 KB
unzip -l Nyx_Store_*_delivery.zip | grep -E "node_modules/|\.git/|db\.json|licensing\.md" || echo "clean"
```

## 3. Reset the demo data (1 minute)

```bash
npm run db:reset
```

Then open `db.seed.json` and decide about the sample order:

- **Keep it** if your listing says demo data is included — it makes "My Orders" and the receipt page show something on first run. It is labelled as demo in the handoff docs.
- **Remove it** if you're selling to a store owner who will deploy immediately; an orphan demo order confuses people. Delete the `orders` array's contents (keep `"orders": []`).

Also confirm `config.js` still has placeholder keys (`pk_test_replace_with_your_paystack_public_key`) and a placeholder WhatsApp number — never your real ones.

## 4. Take the screenshots and video

Follow the shot list in [listing-copy.md §Screenshot & video shot list](./listing-copy.md) — but from the delivered build, with test keys, and with the seller docs already removed. `npm test` output should be the last shot.

## 5. Clean-copy test — the one that matters

Deliver what the buyer will actually receive and prove it runs from nothing:

```bash
# 1. Unpack the archive exactly as the buyer will
rm -rf /tmp/check && mkdir -p /tmp/check
unzip -q Nyx_Store_*_delivery.zip -d /tmp/check/nyx-store
cd /tmp/check/nyx-store

# 2. Confirm nothing sensitive came along (match key shapes, not the words)
grep -rIlE 'sk_live_[A-Za-z0-9]{16,}|pk_live_[A-Za-z0-9]{16,}|sk_test_[A-Za-z0-9]{24,}' . \
  || echo "no real keys"

# 3. Install and test as a buyer would (npm ci mirrors what CI does)
npm ci
npm test                                # expect 43 passing
npm start &                             # then, in another shell:
curl -s localhost:3000/health                                   # {"status":"ok",...}
curl -s -o /dev/null -w '%{http_code}\n' localhost:3000/db.json  # 404
curl -s localhost:3000/api/products | head -c 120                # catalogue JSON
```

If `db.json` did not exist before you ran `npm start`, the log must say it was seeded from `db.seed.json` — that is the buyer's first-run experience.

Then click through once in a browser: add to cart → checkout → Pay-on-Delivery order → receipt → My Orders. Ten clicks, and it's the demo you'll be asked to repeat on a call.

## 6. Deliver

- **ZIP sale:** send the archive plus the `LICENSE` as a PDF and the marketplace receipt. Keep the buyer's business name on file — that is the "one site" you licensed.
- **Private repo sale:** grant access, then archive the repository when the support window ends.
- **Invoice/receipt:** state what was purchased (single-site licence, 30 days support), the date, and the price. If you sold setup separately, list it as a separate line so the boundary is obvious later.

## 7. After the first sale

- **Record what buyers asked.** The same two questions from three different buyers are your next product page section — or your next paid add-on.
- **Never edit a delivered copy in place.** If you fix a bug in your own repo, decide whether it's inside the support window promise before you hand it over.
- **Keep `CHANGELOG.md` current.** It's the cheapest possible proof that the template is alive, and it's the first file a cautious agency opens.
