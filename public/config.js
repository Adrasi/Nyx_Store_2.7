// Nyx Store 3.0 — Shared Storefront & Operations Configuration
// Loaded by the browser (classic script) and required by the Node server, so the
// pricing rules and delivery settings can never drift between the two.
//
// Browser load order: config.js -> pricing.js -> storage.js -> theme.js ...

var STORE_CONFIG = {
  storeName: 'Nyx Store',
  currency: {
    code: 'NGN',
    symbol: '₦',
    locale: 'en-NG'
  },
  delivery: {
    // Flat fee charged below the threshold; free above it. Applied by pricing.js.
    flatFee: 2500,
    freeThreshold: 100000
  },
  paystack: {
    // Replace with your live/test Paystack public key (publishable — safe in the browser)
    publicKey: 'pk_test_replace_with_your_paystack_public_key'
  },
  whatsapp: {
    // Merchant WhatsApp number in international format without '+' or spaces
    merchantNumber: '2348000000000',
    orderPrefix: 'WA',
    // Optional Google Apps Script / serverless webhook to mirror orders into Google Sheets
    enableSheetsWebhook: false,
    sheetsWebhookUrl: ''
  },
  orders: {
    // Max line items and per-line quantity accepted by POST /api/orders
    maxItems: 50,
    maxQuantity: 99
  }
};

// API base URL. Defaults to same-origin, which is correct for both local
// development (bin/server.js serves the static files AND the API on one port) and
// production. Override without editing code when the API lives elsewhere:
//   1. window.NYX_API_URL = 'https://api.example.com'  (set before this file)
//   2. ?api=https://api.example.com                    (handy for staging demos)
var API_URL = (function () {
  if (typeof window === 'undefined' || !window.location) return '';

  var fromQuery = new URLSearchParams(window.location.search).get('api');
  if (fromQuery) return fromQuery.replace(/\/+$/, '');

  if (typeof window.NYX_API_URL === 'string' && window.NYX_API_URL) {
    return window.NYX_API_URL.replace(/\/+$/, '');
  }

  // Opened straight from disk (file://) — there is no origin to be relative to.
  if (window.location.protocol === 'file:') return 'http://localhost:3000';

  return '';
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { STORE_CONFIG: STORE_CONFIG, API_URL: API_URL };
}
