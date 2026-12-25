// Nyx Store 3.0 — Storefront
// Cart state lives in localStorage (storage.js); the API is read-only here.
// Load after config.js -> pricing.js -> storage.js -> whatsapp-checkout.js.

let products = [];
let cart = [];
let category = 'all';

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
  window.NyxPricing
    ? window.NyxPricing.money(n)
    : new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency: 'NGN',
        maximumFractionDigits: 0
      }).format(Number(n) || 0);

function toast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => el.classList.add('hidden'), 2500);
}

function productById(id) {
  return products.find(p => String(p.id) === String(id));
}

function stockOf(product) {
  return typeof product?.stock === 'number' ? product.stock : Infinity;
}

async function load() {
  cart = window.NyxCart.read();

  try {
    const response = await fetch(API_URL + '/api/products');
    if (!response.ok) throw Error('Server unavailable');
    products = await response.json();

    buildCategories();
    renderProducts();
    renderCart();
  } catch (error) {
    console.error(error);
    if ($('status')) {
      $('status').classList.remove('hidden');
      $('status').textContent = 'Could not load store items right now. Please try again shortly.';
    }
  }
}

function buildCategories() {
  const filter = $('categoryFilter');
  if (!filter) return;
  const cats = [...new Set(products.map(p => p.category).filter(Boolean))];
  filter.innerHTML =
    '<option value="all">All categories</option>' +
    cats.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
}

function renderProducts() {
  const grid = $('productGrid');
  if (!grid) return;

  const q = ($('searchInput')?.value || '').trim().toLowerCase();

  const list = products.filter(
    p =>
      (category === 'all' || p.category === category) &&
      (p.name || '').toLowerCase().includes(q)
  );

  const sort = $('sortSelect')?.value || 'default';
  if (sort === 'low') list.sort((a, b) => Number(a.price) - Number(b.price));
  if (sort === 'high') list.sort((a, b) => Number(b.price) - Number(a.price));
  if (sort === 'rating') list.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));

  if ($('status')) {
    $('status').classList.toggle('hidden', list.length > 0);
    $('status').textContent = list.length ? '' : 'No products found.';
  }

  grid.innerHTML = list
    .map(p => {
      const cartItem = cart.find(x => String(x.productId) === String(p.id));
      const name = escapeHtml(p.name || 'Unnamed product');
      const cat = escapeHtml(p.category || '');
      const desc = escapeHtml(p.description || '');
      const img = escapeHtml(p.image || '');
      const pid = escapeHtml(p.id);
      const outOfStock = stockOf(p) <= 0;

      return `
        <article class="flex h-full flex-col overflow-hidden rounded-2xl border bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <img
            src="${img}"
            alt="${name}"
            class="h-56 w-full object-cover"
            onerror="this.onerror=null;this.src='https://placehold.co/800x600?text=Nyx+Store'"
          >
          <div class="flex flex-1 flex-col p-4">
            <p class="text-xs uppercase tracking-widest text-gray-500">${cat}</p>
            <h2 class="mt-1 font-bold">${name}</h2>
            <p class="mt-2 text-sm text-gray-500">${desc}</p>
            <div class="mt-4 flex items-center justify-between">
              <b>${money(p.price)}</b>
              <span class="text-sm">★ ${escapeHtml(p.rating ?? '—')}</span>
            </div>
            ${
              cartItem
                ? `
                  <div class="mt-auto flex items-center justify-between rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
                    <button
                      type="button"
                      data-action="qty"
                      data-product-id="${pid}"
                      data-delta="-1"
                      aria-label="Decrease quantity of ${name}"
                      class="h-11 w-11 rounded-lg font-bold hover:bg-white dark:hover:bg-gray-700"
                    >−</button>
                    <span class="font-semibold">${cartItem.quantity} in cart</span>
                    <button
                      type="button"
                      data-action="qty"
                      data-product-id="${pid}"
                      data-delta="1"
                      aria-label="Increase quantity of ${name}"
                      class="h-11 w-11 rounded-lg font-bold hover:bg-white dark:hover:bg-gray-700"
                    >+</button>
                  </div>
                `
                : `
                  <button
                    type="button"
                    ${outOfStock ? 'disabled' : ''}
                    data-action="add"
                    data-product-id="${pid}"
                    class="mt-auto w-full rounded-xl bg-black py-3 font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-black"
                  >${outOfStock ? 'Out of Stock' : 'Add to Cart'}</button>
                `
            }
          </div>
        </article>
      `;
    })
    .join('');
}

function syncCart() {
  cart = window.NyxCart.read();
  renderProducts();
  renderCart();
}

function addToCart(productId) {
  const product = productById(productId);
  if (!product) return;

  if (stockOf(product) <= 0) {
    toast('This item is out of stock');
    return;
  }

  const existing = cart.find(x => String(x.productId) === String(productId));
  const nextQty = (existing ? existing.quantity : 0) + 1;
  if (nextQty > stockOf(product)) {
    toast(`Only ${stockOf(product)} left in stock`);
    return;
  }

  window.NyxCart.add(product, 1);
  syncCart();
  toast('Added to cart');
}

function changeQty(productId, delta) {
  const item = cart.find(x => String(x.productId) === String(productId));
  if (!item) return;

  const nextQty = item.quantity + delta;
  if (nextQty < 1) {
    window.NyxCart.remove(productId);
    syncCart();
    return;
  }

  const product = productById(productId);
  if (delta > 0 && nextQty > stockOf(product)) {
    toast(`Only ${stockOf(product)} left in stock`);
    return;
  }

  window.NyxCart.setQuantity(productId, nextQty);
  syncCart();
}

function removeCart(productId) {
  window.NyxCart.remove(productId);
  syncCart();
}

function renderCart() {
  const count = cart.reduce((sum, x) => sum + x.quantity, 0);
  const total = cart.reduce((sum, x) => sum + x.price * x.quantity, 0);

  if ($('cartCount')) $('cartCount').textContent = count;
  if ($('cartTotal')) $('cartTotal').textContent = money(total);

  if (!$('cartItems')) return;
  $('cartItems').innerHTML = cart.length
    ? cart
        .map(x => {
          const pid = escapeHtml(x.productId);
          const label = escapeHtml(x.name || 'Unnamed product');
          return `
            <div class="flex gap-3 rounded-xl border p-3 dark:border-gray-800">
              <img
                src="${escapeHtml(x.image)}"
                alt="${label}"
                class="h-16 w-16 rounded-lg object-cover"
                onerror="this.onerror=null;this.src='https://placehold.co/200x200?text=Nyx'"
              >
              <div class="min-w-0 flex-1">
                <p class="truncate font-semibold">${label}</p>
                <p class="text-sm text-gray-500">${money(x.price)}</p>
                <div class="mt-2 flex items-center gap-2">
                  <button type="button" data-action="qty" data-product-id="${pid}" data-delta="-1" aria-label="Decrease quantity of ${label}" class="h-11 w-11 rounded-lg border disabled:opacity-50">−</button>
                  <span>${x.quantity}</span>
                  <button type="button" data-action="qty" data-product-id="${pid}" data-delta="1" aria-label="Increase quantity of ${label}" class="h-11 w-11 rounded-lg border disabled:opacity-50">+</button>
                  <button type="button" data-action="remove" data-product-id="${pid}" class="ml-auto text-sm text-red-500">Remove</button>
                </div>
              </div>
            </div>
          `;
        })
        .join('')
    : '<p class="py-12 text-center text-gray-500">Your cart is empty.</p>';
}

// --- Cart drawer + storefront event wiring ---------------------------------
// All row actions are delegated from data-* attributes. Never build an inline
// handler from interpolated data: HTML entity decoding happens before the JS
// parser runs, so an escaped quote can still break out of an onclick string.

document.addEventListener('click', event => {
  const trigger = event.target.closest('[data-action]');
  if (!trigger || trigger.disabled) return;

  const action = trigger.dataset.action;
  const productId = trigger.dataset.productId;

  if (action === 'add') addToCart(productId);
  else if (action === 'qty') changeQty(productId, Number(trigger.dataset.delta));
  else if (action === 'remove') removeCart(productId);
});

const cartDrawer = $('cartDrawer');

function openCart() {
  if (!cartDrawer) return;
  cartDrawer.classList.remove('hidden');
  cartDrawer.setAttribute('aria-hidden', 'false');
  $('closeCartBtn')?.focus();
}

function closeCart() {
  if (!cartDrawer) return;
  cartDrawer.classList.add('hidden');
  cartDrawer.setAttribute('aria-hidden', 'true');
}

$('cartBtn')?.addEventListener('click', openCart);
$('closeCartBtn')?.addEventListener('click', closeCart);

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && cartDrawer && !cartDrawer.classList.contains('hidden')) closeCart();
});

$('checkoutBtn')?.addEventListener('click', () => {
  if (!cart.length) return toast('Your cart is empty');
  location.href = 'checkout.html';
});

$('quickWhatsappBtn')?.addEventListener('click', () => {
  if (!cart.length) return toast('Your cart is empty');

  const totals = window.NyxPricing
    ? window.NyxPricing.computeTotals(cart, null)
    : {
        subtotal: cart.reduce((s, x) => s + x.price * x.quantity, 0),
        discount: 0,
        deliveryFee: window.STORE_CONFIG?.delivery?.flatFee ?? 2500,
        total: cart.reduce((s, x) => s + x.price * x.quantity, 0) + 2500
      };

  const orderCode = window.NyxWhatsApp?.generateWhatsAppOrderId() || ('WA-' + Date.now());
  const draftOrder = {
    id: orderCode,
    orderCode,
    items: cart.map(x => ({
      sku: x.sku,
      name: x.name,
      price: x.price,
      quantity: x.quantity,
      total: x.price * x.quantity
    })),
    subtotal: totals.subtotal,
    deliveryFee: totals.deliveryFee,
    discount: totals.discount,
    total: totals.total
  };
  const url = window.NyxWhatsApp?.buildWhatsAppUrl(draftOrder);
  if (url) window.open(url, '_blank', 'noopener');
});

$('searchInput')?.addEventListener('input', renderProducts);
$('categoryFilter')?.addEventListener('change', e => {
  category = e.target.value;
  renderProducts();
});
$('sortSelect')?.addEventListener('change', renderProducts);

document.addEventListener('DOMContentLoaded', load);
