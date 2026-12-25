// Nyx Store 3.0 — Shared Pricing Rules
// Single source of truth for subtotal / discount / delivery / total, used by the
// storefront, the checkout page, and the WhatsApp link builder so the three
// surfaces can never disagree. Load AFTER config.js and BEFORE script.js,
// checkout.js or whatsapp-checkout.js.
//
// Doubles as a CommonJS module so the same rules can be unit-tested:
//   const { computeTotals } = require('./pricing');
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.NyxPricing = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var PROMO_CODES = {
    NYX10: 0.1,
    WELCOME15: 0.15
  };

  var DEFAULTS = {
    currency: { code: 'NGN', symbol: '₦', locale: 'en-NG' },
    delivery: { flatFee: 2500, freeThreshold: 100000 }
  };

  // Resolves the effective config: an explicit object wins, then the browser
  // global, then built-in defaults. The Node server passes STORE_CONFIG in
  // explicitly so both sides price identically.
  function config(override) {
    var cfg = override || (typeof globalThis !== 'undefined' && globalThis.STORE_CONFIG) || {};
    var delivery = cfg.delivery || {};
    return {
      currency: cfg.currency || DEFAULTS.currency,
      delivery: {
        flatFee: delivery.flatFee != null ? Number(delivery.flatFee) : DEFAULTS.delivery.flatFee,
        freeThreshold:
          delivery.freeThreshold != null
            ? Number(delivery.freeThreshold)
            : DEFAULTS.delivery.freeThreshold
      }
    };
  }

  function money(amount, override) {
    var cur = config(override).currency;
    return new Intl.NumberFormat(cur.locale || 'en-NG', {
      style: 'currency',
      currency: cur.code || 'NGN',
      maximumFractionDigits: 0
    }).format(Number(amount) || 0);
  }

  function lineTotal(item) {
    var qty = Math.max(1, Number(item.quantity != null ? item.quantity : item.qty) || 1);
    return Number(item.price || 0) * qty;
  }

  function subtotal(items) {
    return (items || []).reduce(function (sum, item) {
      return sum + lineTotal(item);
    }, 0);
  }

  function promoRate(code) {
    var key = String(code || '').trim().toUpperCase();
    return PROMO_CODES[key] || 0;
  }

  // Free delivery once the subtotal clears the configured threshold.
  function deliveryFee(sub, override) {
    if (!(sub > 0)) return 0; // nothing in the cart, nothing to ship
    var delivery = config(override).delivery;
    if (delivery.freeThreshold > 0 && sub >= delivery.freeThreshold) return 0;
    return delivery.flatFee;
  }

  function computeTotals(items, promoCode, override) {
    var sub = subtotal(items);
    var rate = promoRate(promoCode);
    var discount = rate ? Math.round(sub * rate) : 0;
    var shipping = deliveryFee(sub, override);
    return {
      subtotal: sub,
      promoCode: rate ? String(promoCode).trim().toUpperCase() : null,
      discount: discount,
      deliveryFee: shipping,
      freeDelivery: shipping === 0 && sub > 0,
      total: Math.max(sub + shipping - discount, 0)
    };
  }

  return {
    PROMO_CODES: PROMO_CODES,
    config: config,
    money: money,
    lineTotal: lineTotal,
    subtotal: subtotal,
    promoRate: promoRate,
    deliveryFee: deliveryFee,
    computeTotals: computeTotals
  };
});
