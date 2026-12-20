# Nyx Store 3.0 — Buyer Handoff & Deployment Blueprint

## Overview
Nyx Store 3.0 is a turnkey e-commerce storefront + WhatsApp Commerce operations kit. It combines a responsive Tailwind CSS storefront, multi-method checkout (**Paystack**, **Order via WhatsApp**, and **Pay on Delivery**), an Express/`json-server` mock API, a standalone CSV payment reconciliation module, and an AI operations prompt pack.

---

## Repository Layout

```text
Nyx_Store_3.0_Blueprint/
├── index.html                 # Product catalog, search/filter/sort, cart drawer + Quick WhatsApp button
├── checkout.html              # Multi-method checkout (Paystack, WhatsApp Checkout, Pay on Delivery)
├── success.html / success.js  # Order confirmation receipt page
├── orders.html                # Customer order history
├── login.html / signup.html / account.html / auth.js  # Demo customer authentication
├── config.js                  # Central API_URL, Paystack public key, WhatsApp & delivery config
├── whatsapp-checkout.js       # Order_ID generator (WA-YYYYMMDD-XXXX), wa.me link builder & Sheets mirror
├── script.js / checkout.js / theme.js
├── server.js                  # Node server with /health, static file guards & /reconcile-preview
├── data.json                  # Clean seed products (SKU-101..108), empty cart, sanitized demo records
├── api/
│   ├── reconcile-csv.js       # Matches WhatsApp orders against gateway/bank CSV rows
│   └── sheets-webhook.js      # Google Apps Script template to append orders into Google Sheets
├── ops-kit/
│   ├── prompts/               # Agent-ready prompts (house-rules.md, price-check.md, reconciliation.md)
│   ├── templates/             # 3-touch abandoned-cart recovery sequence (recovery-flows.md)
│   └── sheets-schema.json     # Exact column headers for the 5-tab Google Sheets tracker
└── .env.example               # Placeholder environment variables
```

---

## 15-Minute Launch Checklist

1. **Install & Run Locally:**
   ```bash
   npm install
   npm start
   ```
   Open `http://localhost:3000`.
2. **Configure Store Settings (`config.js`):**
   - Replace `API_URL` production fallback with your live Render/Node URL.
   - Set `STORE_CONFIG.whatsapp.merchantNumber` (international format without `+`, e.g., `2348012345678`).
   - Replace `STORE_CONFIG.paystack.publicKey` with your Paystack public key.
3. **Optional Google Sheets Live Order Mirror:**
   - Open your 5-tab Google Sheets tracker → **Extensions → Apps Script**.
   - Paste the commented handler from `api/sheets-webhook.js` and deploy as a Web App.
   - Paste the Web App URL into `STORE_CONFIG.whatsapp.sheetsWebhookUrl` and set `enableSheetsWebhook: true`.
4. **Activate AI Store Operations (`ops-kit/`):**
   - Pin `ops-kit/prompts/house-rules.md` in your AI agent (Meta Muse, Claude, or ChatGPT).
   - Schedule `price-check.md` (morning) and `reconciliation.md` (evening) using staging-only tabs.

---

## Handover & Production Notes
- **Buyer Supplies:** Custom domain, hosting account, WhatsApp Business phone number, Paystack merchant keys, and Google Workspace/Sheets copy.
- **Database Upgrade Path:** `json-server` (`data.json`) is designed for rapid demos and lightweight deployments. Before scaling high-volume production traffic, swap `data.json` for PostgreSQL/Supabase and verify Paystack webhooks server-side.
