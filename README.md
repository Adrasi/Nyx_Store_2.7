# Nyx Store 3.0 — Commerce & WhatsApp Ops Blueprint

Nyx Store 3.0 is a clean, modular e-commerce storefront and operations kit built with HTML5, Tailwind CSS, vanilla JavaScript, and Node.js (`json-server`).

See **[BUYER_HANDOFF.md](./BUYER_HANDOFF.md)** for the full architecture map, Google Sheets webhook setup, and 15-minute deployment checklist.

## Key Features
- **Storefront & Cart:** Search, category filters, sorting, dark mode, XSS-safe rendering, stock validation, and promo codes (`NYX10`, `WELCOME15`).
- **3 Checkout Flows:** Online card/transfer via **Paystack**, **Order via WhatsApp** (auto-generates `WA-YYYYMMDD-XXXX` Order IDs + pre-filled `wa.me` links), and **Pay on Delivery**.
- **Operations & Reconciliation Kit (`ops-kit/` & `api/`):** Standalone gateway CSV reconciliation engine, Google Apps Script Sheets webhook template, 3-touch abandoned-cart recovery scripts, and agent-ready prompts.

## Quick Start
```bash
npm install
npm start
```
Visit `http://localhost:3000`.
