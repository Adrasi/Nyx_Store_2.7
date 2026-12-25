// Nyx Store 3.0 — WhatsApp Commerce Checkout & Sheets Payload Helper
// Depends on config.js (STORE_CONFIG) loaded earlier.

(function (global) {
  function getCfg() {
    return global.STORE_CONFIG || {
      storeName: 'Nyx Store',
      currency: { code: 'NGN', symbol: '₦', locale: 'en-NG' },
      delivery: { flatFee: 2500, freeThreshold: 100000 },
      whatsapp: {
        merchantNumber: '2348000000000',
        orderPrefix: 'WA',
        enableSheetsWebhook: false,
        sheetsWebhookUrl: ''
      }
    };
  }

  function formatNaira(amount) {
    // Prefer the shared pricing module so every surface formats identically.
    if (global.NyxPricing && typeof global.NyxPricing.money === 'function') {
      return global.NyxPricing.money(amount);
    }
    var cfg = getCfg();
    return new Intl.NumberFormat(cfg.currency.locale || 'en-NG', {
      style: 'currency',
      currency: cfg.currency.code || 'NGN',
      maximumFractionDigits: 0
    }).format(Number(amount) || 0);
  }

  function generateWhatsAppOrderId(date) {
    var d = date || new Date();
    var cfg = getCfg();
    var prefix = (cfg.whatsapp && cfg.whatsapp.orderPrefix) || 'WA';
    var yyyy = d.getFullYear();
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    var rand = Math.floor(1000 + Math.random() * 9000);
    return prefix + '-' + yyyy + mm + dd + '-' + rand;
  }

  function buildWhatsAppMessage(order) {
    var cfg = getCfg();
    var lines = [
      'Hello ' + (cfg.storeName || 'Nyx Store') + '! I would like to complete my order:',
      '',
      '*Order ID:* ' + (order.orderCode || order.id),
      ...(order.items || []).map(function (item, idx) {
        var skuTag = item.sku ? ' [' + item.sku + ']' : '';
        var qty = Math.max(1, Number(item.quantity || item.qty || 1));
        var lineTotal = item.total != null ? item.total : Number(item.price || 0) * qty;
        return (idx + 1) + '. ' + (item.name || item.title) + skuTag + ' x' + qty + ' — ' + formatNaira(lineTotal);
      }),
      '',
      '*Subtotal:* ' + formatNaira(order.subtotal),
      '*Delivery:* ' + (Number(order.deliveryFee) === 0 ? 'FREE' : formatNaira(order.deliveryFee))
    ];

    if (Number(order.discount) > 0) {
      lines.push('*Discount (' + (order.promoCode || 'PROMO') + '):* -' + formatNaira(order.discount));
    }

    lines.push('*Total Payable:* ' + formatNaira(order.total));

    if (order.customer) {
      if (order.customer.name) lines.push('*Name:* ' + order.customer.name);
      if (order.customer.phone) lines.push('*Phone:* ' + order.customer.phone);
      if (order.customer.address || order.customer.city) {
        lines.push('*Delivery To:* ' + [order.customer.address, order.customer.city].filter(Boolean).join(', '));
      }
    }

    lines.push('', 'Please confirm availability and payment details so I can send my transfer reference.');
    return lines.join('\n');
  }

  function buildWhatsAppUrl(order) {
    var cfg = getCfg();
    var number = String((cfg.whatsapp && cfg.whatsapp.merchantNumber) || '').replace(/\D/g, '');
    var text = buildWhatsAppMessage(order);
    return 'https://wa.me/' + number + '?text=' + encodeURIComponent(text);
  }

  // Formats a 16-column array matching WhatsApp_Orders columns A:P
  function toSheetsRow(order) {
    var itemsSummary = (order.items || [])
      .map(function (i) {
        return (i.sku || 'ITEM') + 'x' + Math.max(1, Number(i.quantity || i.qty || 1));
      })
      .join(', ');
    var totalQty = (order.items || []).reduce(function (s, i) {
      return s + Math.max(1, Number(i.quantity || i.qty || 1));
    }, 0);

    return [
      order.orderCode || order.id,
      (order.createdAt || new Date().toISOString()).slice(0, 10),
      (order.customer && order.customer.name) || order.userName || 'WhatsApp Buyer',
      (order.customer && order.customer.phone) || '',
      '', // Normalized_Phone formula in Sheet
      itemsSummary,
      totalQty,
      Number(order.total || 0),
      order.reference || '',
      order.paymentStatus === 'paid' ? 'Verified' : 'Pending',
      'Awaiting Payment',
      order.customer ? [order.customer.address, order.customer.city].filter(Boolean).join(', ') : '',
      false, // Touch_1
      false, // Touch_2
      false, // Touch_3
      '' // Recovery_Status formula in Sheet
    ];
  }

  async function mirrorOrderToSheets(order) {
    var cfg = getCfg();
    if (!cfg.whatsapp || !cfg.whatsapp.enableSheetsWebhook || !cfg.whatsapp.sheetsWebhookUrl) {
      return false;
    }
    try {
      await fetch(cfg.whatsapp.sheetsWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tab: 'WhatsApp_Orders',
          order: order,
          row: toSheetsRow(order)
        })
      });
      return true;
    } catch (err) {
      console.warn('Sheets webhook mirror skipped:', err);
      return false;
    }
  }

  global.NyxWhatsApp = {
    generateWhatsAppOrderId: generateWhatsAppOrderId,
    buildWhatsAppMessage: buildWhatsAppMessage,
    buildWhatsAppUrl: buildWhatsAppUrl,
    toSheetsRow: toSheetsRow,
    mirrorOrderToSheets: mirrorOrderToSheets
  };
})(window);
