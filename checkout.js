// Nyx Store 3.0 — Checkout
// The browser sends WHAT the customer wants; the server decides what it costs.
// Totals shown here come from pricing.js for display, and the order that gets
// created is priced again on the server (prices, promo, delivery, stock).
// Load after config.js -> pricing.js -> storage.js -> whatsapp-checkout.js.

const PAYSTACK_PUBLIC_KEY = (window.STORE_CONFIG?.paystack?.publicKey) || 'pk_test_replace_with_your_paystack_public_key';

const PROMO_CODES = window.NyxPricing?.PROMO_CODES || { NYX10: 0.1, WELCOME15: 0.15 };
const pricing = window.NyxPricing || null;

function totalsFor(items, promoCode) {
  if (pricing) return pricing.computeTotals(items, promoCode);

  const sub = items.reduce((s, x) => s + x.price * x.quantity, 0);
  const rate = PROMO_CODES[String(promoCode || '').toUpperCase()] || 0;
  const discount = rate ? Math.round(sub * rate) : 0;
  const delivery = window.STORE_CONFIG?.delivery || {};
  const freeOver = delivery.freeThreshold ?? 100000;
  const deliveryFee = sub <= 0 || (freeOver > 0 && sub >= freeOver) ? 0 : delivery.flatFee ?? 2500;

  return {
    subtotal: sub,
    discount,
    deliveryFee,
    freeDelivery: deliveryFee === 0 && sub > 0,
    total: Math.max(sub + deliveryFee - discount, 0)
  };
}

let cart = [];
let appliedPromoCode = null;

const $ = id => document.getElementById(id);

const escapeHtml = str =>
  String(str ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));

const money = n =>
  pricing
    ? pricing.money(n)
    : new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency: 'NGN',
        maximumFractionDigits: 0
      }).format(Number(n) || 0);

function message(text, error = true) {
  const el = $('checkoutMessage');
  if (!el) return;
  el.textContent = text;
  el.className = `mt-4 rounded-xl p-4 ${error ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`;
}

function getSelectedPaymentMethod() {
  return document.querySelector('input[name="paymentMethod"]:checked')?.value || 'Paystack';
}

function load() {
  cart = window.NyxCart.read();

  if (!cart.length) {
    message('Your cart is empty.');
    if ($('placeOrderBtn')) $('placeOrderBtn').disabled = true;
    render();
    return;
  }
  render();
}

function currentTotals() {
  return totalsFor(cart, appliedPromoCode);
}

function promoMessage(text, ok) {
  const el = $('promoMessage');
  if (!el) return;
  el.textContent = text;
  el.className = `mt-2 text-sm ${ok ? 'text-green-600' : 'text-red-500'}`;
}

function applyPromo() {
  const code = ($('promoInput')?.value || '').trim().toUpperCase();
  if (!code) return;

  const rate = PROMO_CODES[code];
  if (!rate) {
    appliedPromoCode = null;
    promoMessage('That promo code is not valid.', false);
    render();
    return;
  }

  appliedPromoCode = code;
  promoMessage(`"${code}" applied — ${rate * 100}% off.`, true);
  render();
}

function render() {
  const { subtotal: sub, discount, deliveryFee, total } = currentTotals();

  if ($('summaryItems')) {
    $('summaryItems').innerHTML = cart
      .map(
        x => `
          <div class="flex items-center gap-3">
            <img
              src="${escapeHtml(x.image)}"
              alt="${escapeHtml(x.name)}"
              class="h-14 w-14 rounded-lg object-cover"
              onerror="this.onerror=null;this.src='https://placehold.co/200x200?text=Nyx'"
            >
            <div class="min-w-0 flex-1">
              <p class="font-semibold">${escapeHtml(x.name)}</p>
              <p class="text-sm text-gray-500">${x.quantity} × ${money(x.price)}</p>
            </div>
            <b>${money(x.price * x.quantity)}</b>
          </div>
        `
      )
      .join('');
  }

  if ($('subtotal')) $('subtotal').textContent = money(sub);
  if ($('deliveryFee')) {
    $('deliveryFee').textContent = deliveryFee === 0 && sub > 0 ? 'FREE' : money(deliveryFee);
    $('deliveryFee').classList.toggle('text-green-600', deliveryFee === 0 && sub > 0);
  }
  if ($('discountAmount')) $('discountAmount').textContent = '−' + money(discount);
  if ($('discountRow')) {
    $('discountRow').classList.toggle('hidden', discount <= 0);
    $('discountRow').classList.toggle('flex', discount > 0);
  }
  if ($('grandTotal')) $('grandTotal').textContent = money(total);

  if ($('placeOrderBtn')) {
    const method = getSelectedPaymentMethod();
    $('placeOrderBtn').textContent =
      method === 'Paystack'
        ? 'Pay with Paystack'
        : method === 'WhatsApp Checkout'
          ? 'Continue to WhatsApp'
          : 'Place Order';
  }
}

function customerDetails() {
  return {
    name: $('customerName').value.trim(),
    email: $('customerEmail').value.trim(),
    phone: $('customerPhone').value.trim(),
    address: $('customerAddress').value.trim(),
    city: $('customerCity').value.trim()
  };
}

// Creates the order server-side. Only product ids and quantities are sent —
// no prices, no totals, no payment status.
async function createOrder(paymentMethod) {
  const response = await fetch(API_URL + '/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: cart.map(x => ({ productId: x.productId, quantity: x.quantity })),
      customer: customerDetails(),
      promoCode: appliedPromoCode,
      paymentMethod
    })
  });

  let body = {};
  try {
    body = await response.json();
  } catch {
    /* non-JSON error */
  }

  if (!response.ok) {
    const error = new Error(body.error || 'Could not place the order');
    error.status = response.status;
    error.details = body.details;
    throw error;
  }
  return body; // { order, accessToken }
}

async function verifyCardPayment(order, accessToken, reference) {
  const response = await fetch(API_URL + '/api/payments/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId: order.id, reference, accessToken })
  });

  let body = {};
  try {
    body = await response.json();
  } catch {
    /* ignore */
  }
  return { ok: response.ok, status: response.status, body };
}

function finish(order, accessToken, { openWhatsApp = false } = {}) {
  window.NyxOrders.remember(order, accessToken);
  window.NyxCart.clear();

  if (openWhatsApp && window.NyxWhatsApp) {
    const url = window.NyxWhatsApp.buildWhatsAppUrl(order);
    if (url) window.open(url, '_blank', 'noopener');
  }

  location.href =
    'success.html?orderId=' +
    encodeURIComponent(order.id) +
    '&token=' +
    encodeURIComponent(accessToken);
}

function describeStockProblem(details) {
  if (!details || !Array.isArray(details.stock)) return null;
  return details.stock
    .map(item => `${item.name}: only ${item.available} left`)
    .join('; ');
}

async function placeOrder(event) {
  event.preventDefault();

  const form = $('checkoutForm');
  if (!form.reportValidity()) return;

  if (!cart.length) {
    message('Your cart is empty.');
    return;
  }

  const method = getSelectedPaymentMethod();
  const button = $('placeOrderBtn');
  button.disabled = true;

  // ---- Pay on Delivery / WhatsApp: no gateway involved --------------------
  if (method === 'Pay on Delivery' || method === 'WhatsApp Checkout') {
    button.textContent = method === 'WhatsApp Checkout' ? 'Opening WhatsApp...' : 'Placing order...';

    try {
      const { order, accessToken } = await createOrder(method);
      if (window.NyxWhatsApp) await window.NyxWhatsApp.mirrorOrderToSheets(order);
      finish(order, accessToken, { openWhatsApp: method === 'WhatsApp Checkout' });
    } catch (error) {
      const stockNote = describeStockProblem(error.details);
      message(stockNote ? `Please update your cart — ${stockNote}.` : 'Could not place the order. Please try again.');
      console.error(error);
      button.disabled = false;
      render();
    }
    return;
  }

  // ---- Paystack: create the order first, then charge against its total ----
  if (typeof PaystackPop === 'undefined') {
    message('Payment popup failed to load. Check your internet connection and refresh the page.');
    button.disabled = false;
    render();
    return;
  }

  let created;
  try {
    button.textContent = 'Reserving your order...';
    created = await createOrder('Paystack');
  } catch (error) {
    const stockNote = describeStockProblem(error.details);
    message(stockNote ? `Please update your cart — ${stockNote}.` : 'Could not start the payment. Please try again.');
    console.error(error);
    button.disabled = false;
    render();
    return;
  }

  const { order, accessToken } = created;
  button.textContent = 'Opening Paystack...';

  const popup = new PaystackPop();
  popup.newTransaction({
    key: PAYSTACK_PUBLIC_KEY,
    email: order.customer.email,
    // Charge the server's total, not the one rendered on this page.
    amount: Math.round(Number(order.total) * 100),
    currency: 'NGN',
    reference: order.orderCode,
    onSuccess: async transaction => {
      button.textContent = 'Confirming payment...';

      const verification = await verifyCardPayment(order, accessToken, transaction.reference);

      if (verification.ok) {
        finish(verification.body.order || order, accessToken);
        return;
      }

      // 503 = server has no secret key configured. The order stays pending and
      // the customer still gets a receipt, clearly marked as unconfirmed.
      if (verification.status === 503) {
        finish(order, accessToken);
        return;
      }

      message(
        `Payment could not be confirmed${transaction.reference ? ` (ref: ${transaction.reference})` : ''}. ` +
          'Do not pay again — contact support with this reference and your order ID ' +
          order.id +
          '.'
      );
      button.disabled = false;
      render();
    },
    onCancel: () => {
      message(
        `Payment cancelled. Your order ${order.orderCode} was saved as pending — you can retry from this page or contact us with that ID.`
      );
      button.disabled = false;
      render();
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('input[name="paymentMethod"]').forEach(x => x.addEventListener('change', render));
  $('checkoutForm')?.addEventListener('submit', placeOrder);
  $('promoApplyBtn')?.addEventListener('click', applyPromo);
  load();
});
