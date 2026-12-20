// Nyx Store 3.0 — Shared Storefront & Operations Configuration
// Load this BEFORE any other script (auth.js, whatsapp-checkout.js, script.js, checkout.js, success.js).

var API_URL = (function () {
  var isLocal =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

  if (isLocal) {
    return 'http://localhost:3000';
  }

  // Replace with your deployed backend URL in production
  return 'https://nyx-store-api.onrender.com';
})();

var STORE_CONFIG = {
  storeName: 'Nyx Store',
  currency: {
    code: 'NGN',
    symbol: '₦',
    locale: 'en-NG'
  },
  delivery: {
    flatFee: 2500,
    freeThreshold: 100000
  },
  paystack: {
    // Replace with your live/test Paystack public key
    publicKey: 'pk_test_replace_with_your_paystack_public_key'
  },
  whatsapp: {
    // Merchant WhatsApp number in international format without '+' or spaces
    merchantNumber: '2348000000000',
    orderPrefix: 'WA',
    // Optional Google Apps Script / serverless webhook to mirror orders into Google Sheets
    enableSheetsWebhook: false,
    sheetsWebhookUrl: ''
  }
};
