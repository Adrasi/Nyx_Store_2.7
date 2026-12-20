// API_URL now comes from config.js (loaded before this file)
const PAYSTACK_PUBLIC_KEY = (window.STORE_CONFIG?.paystack?.publicKey) || 'pk_test_replace_with_your_paystack_public_key';
const DELIVERY_FEE = (window.STORE_CONFIG?.delivery?.flatFee) ?? 2500;

const PROMO_CODES = {
  NYX10: 0.1,
  WELCOME15: 0.15
};

let cart = [];
let appliedPromoCode = null;
const currentUser = (() => {
  try {
    return JSON.parse(localStorage.getItem('nyxCurrentUser') || 'null');
  } catch {
    return null;
  }
})();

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
  new Intl.NumberFormat('en-NG', {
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

function normalize(x) {
  const fallbackName = x.name ?? x.title ?? 'Unnamed product';
  return {
    id: x.id,
    productId: x.productId ?? x.id,
    sku: x.sku ?? `SKU-${100 + Number(x.productId || x.id || 0)}`,
    name: fallbackName,
    title: fallbackName,
    price: Number(x.price) || 0,
    image: x.image || '',
    quantity: Math.max(1, Number(x.quantity ?? x.qty ?? 1)),
    custom: Boolean(x.custom)
  };
}

function getSelectedPaymentMethod() {
  return document.querySelector('input[name="paymentMethod"]:checked')?.value || 'Paystack';
}

async function load() {
  if (!currentUser) {
    location.href = 'login.html?redirect=checkout.html';
    return;
  }
  if ($('customerName')) $('customerName').value = currentUser.name || '';
  if ($('customerEmail')) $('customerEmail').value = currentUser.email || '';

  try {
    const r = await fetch(API_URL + '/cart');
    if (!r.ok) throw Error();
    cart = (await r.json()).map(normalize);
    if (!cart.length) {
      message('Your cart is empty.');
      if ($('placeOrderBtn')) $('placeOrderBtn').disabled = true;
      return;
    }
    render();
  } catch (e) {
    message('Could not load your cart. Please refresh and try again.');
  }
}

function subtotal() {
  return cart.reduce((s, x) => s + x.price * x.quantity, 0);
}

function getDiscount(sub = subtotal()) {
  if (!appliedPromoCode || !PROMO_CODES[appliedPromoCode]) return 0;
  return Math.round(sub * PROMO_CODES[appliedPromoCode]);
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
  const sub = subtotal();
  const discount = getDiscount(sub);
  const total = Math.max(sub + DELIVERY_FEE - discount, 0);

  if ($('summaryItems')) {
    $('summaryItems').innerHTML = cart
      .map(
        x => `
          <div class="flex items-center gap-3">
            <img
              src="${escapeHtml(x.image)}"
              alt="${escapeHtml(x.title || x.name)}"
              class="h-14 w-14 rounded-lg object-cover"
              onerror="this.onerror=null;this.src='https://placehold.co/200x200?text=Nyx'"
            >
            <div class="min-w-0 flex-1">
              <p class="font-semibold">${escapeHtml(x.title || x.name)}</p>
              <p class="text-sm text-gray-500">${x.quantity} × ${money(x.price)}</p>
            </div>
            <b>${money(x.price * x.quantity)}</b>
          </div>
        `
      )
      .join('');
  }

  if ($('subtotal')) $('subtotal').textContent = money(sub);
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

async function saveOrder(paymentStatus, reference = null, paymentMethod = 'Paystack') {
  const sub = subtotal();
  const discount = getDiscount(sub);
  const total = Math.max(sub + DELIVERY_FEE - discount, 0);

  const orderCode = window.NyxWhatsApp?.generateWhatsAppOrderId() || ('WA-' + Date.now());
  const order = {
    orderCode,
    userId: currentUser.id,
    userEmail: currentUser.email,
    userName: currentUser.name,
    customer: {
      name: $('customerName').value.trim(),
      email: $('customerEmail').value.trim(),
      phone: $('customerPhone').value.trim(),
      address: $('customerAddress').value.trim(),
      city: $('customerCity').value.trim()
    },
    items: cart.map(x => ({
      productId: x.productId,
      sku: x.sku,
      name: x.title || x.name,
      price: x.price,
      quantity: x.quantity,
      total: x.price * x.quantity,
      custom: x.custom
    })),
    subtotal: sub,
    deliveryFee: DELIVERY_FEE,
    discount,
    total,
    promoCode: appliedPromoCode,
    paymentMethod,
    paymentStatus,
    reference,
    status: paymentStatus === 'paid' ? 'Payment successful' : 'Order placed',
    createdAt: new Date().toISOString()
  };

  const r = await fetch(API_URL + '/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(order)
  });
  if (!r.ok) throw Error('Order save failed');

  const saved = await r.json();

  // Decrement stock best-effort for purchased items
  try {
    const prodRes = await fetch(API_URL + '/products');
    if (prodRes.ok) {
      const latestProducts = await prodRes.json();
      await Promise.allSettled(
        cart.map(item => {
          const prod = latestProducts.find(p => String(p.id) === String(item.productId));
          if (!prod || typeof prod.stock !== 'number') return Promise.resolve();
          const nextStock = Math.max(0, prod.stock - item.quantity);
          return fetch(API_URL + '/products/' + encodeURIComponent(prod.id), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ stock: nextStock })
          });
        })
      );
    }
  } catch {
    // ignore stock sync error so order confirmation still completes
  }

  await Promise.allSettled(
    cart.map(x => fetch(API_URL + '/cart/' + encodeURIComponent(x.id), { method: 'DELETE' }))
  );

  await window.NyxWhatsApp?.mirrorOrderToSheets(saved);
  localStorage.setItem('nyxLastOrder', JSON.stringify(saved));
  if (paymentMethod === 'WhatsApp Checkout' && window.NyxWhatsApp) {
    const waUrl = window.NyxWhatsApp.buildWhatsAppUrl(saved);
    window.open(waUrl, '_blank', 'noopener');
  }
  location.href = 'success.html?orderId=' + encodeURIComponent(saved.id);
}

async function placeOrder(e) {
  e.preventDefault();

  const form = $('checkoutForm');
  if (!form.reportValidity()) return;

  const method = getSelectedPaymentMethod();
  const button = $('placeOrderBtn');
  button.disabled = true;

  if (method === 'Pay on Delivery' || method === 'WhatsApp Checkout') {
    button.textContent = method === 'WhatsApp Checkout' ? 'Opening WhatsApp...' : 'Placing order...';
    try {
      await saveOrder('pending', null, method);
    } catch (err) {
      console.error(err);
      message('Could not place the order. Please try again.');
      button.disabled = false;
      render();
    }
    return;
  }

  if (typeof PaystackPop === 'undefined') {
    message('Payment popup failed to load. Check your internet connection and refresh the page.');
    button.disabled = false;
    render();
    return;
  }

  const sub = subtotal();
  const total = Math.max(sub + DELIVERY_FEE - getDiscount(sub), 0);

  button.textContent = 'Opening Paystack...';

  const popup = new PaystackPop();
  popup.newTransaction({
    key: PAYSTACK_PUBLIC_KEY,
    email: $('customerEmail').value.trim(),
    amount: Math.round(total * 100), // Paystack expects kobo
    currency: 'NGN',
    onSuccess: async transaction => {
      button.textContent = 'Saving order...';
      try {
        await saveOrder('paid', transaction.reference, 'Paystack');
      } catch (err) {
        console.error(err);
        message('Payment succeeded, but the order could not be saved. Do not pay again—contact support with ref: ' + transaction.reference);
        button.disabled = false;
      }
    },
    onCancel: () => {
      message('Payment cancelled. Your cart is still safe.');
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
