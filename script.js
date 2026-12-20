// API_URL now comes from config.js (loaded before this file)

let products = [];
let cart = [];
let category = 'all';
const pendingCartIds = new Set();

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

function toast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => el.classList.add('hidden'), 2500);
}

function normalizeCartItem(item, product) {
  const fallbackName = item.name ?? item.title ?? product?.name ?? product?.title ?? 'Unnamed product';
  return {
    id: item.id,
    productId: item.productId ?? product?.id ?? item.id,
    sku: item.sku ?? product?.sku ?? `SKU-${100 + Number(product?.id || item.productId || 0)}`,
    name: fallbackName,
    title: fallbackName,
    price: Number(item.price ?? product?.price ?? 0),
    image: item.image ?? product?.image ?? '',
    quantity: Math.max(1, Number(item.quantity ?? item.qty ?? 1)),
    custom: Boolean(item.custom)
  };
}

async function load() {
  try {
    const [p, c] = await Promise.all([
      fetch(API_URL + '/products'),
      fetch(API_URL + '/cart')
    ]);
    if (!p.ok || !c.ok) throw Error('Server unavailable');

    products = await p.json();
    cart = (await c.json()).map(x =>
      normalizeCartItem(x, products.find(prod => String(prod.id) === String(x.productId)))
    );

    buildCategories();
    renderProducts();
    renderCart();
  } catch (e) {
    console.error(e);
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
      (p.name || p.title || '').toLowerCase().includes(q)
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
      const isBusy = cartItem ? pendingCartIds.has(String(cartItem.id)) : pendingCartIds.has(`add-${p.id}`);
      const name = escapeHtml(p.name || p.title || 'Unnamed product');
      const cat = escapeHtml(p.category || '');
      const desc = escapeHtml(p.description || '');
      const img = escapeHtml(p.image || '');
      const pid = escapeHtml(p.id);
      const outOfStock = typeof p.stock === 'number' && p.stock <= 0;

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
                      ${isBusy ? 'disabled' : ''}
                      onclick="changeQty('${escapeHtml(cartItem.id)}', -1)"
                      class="h-10 w-10 rounded-lg font-bold hover:bg-white disabled:opacity-50 dark:hover:bg-gray-700"
                    >−</button>
                    <span class="font-semibold">${cartItem.quantity} in cart</span>
                    <button
                      ${isBusy ? 'disabled' : ''}
                      onclick="changeQty('${escapeHtml(cartItem.id)}', 1)"
                      class="h-10 w-10 rounded-lg font-bold hover:bg-white disabled:opacity-50 dark:hover:bg-gray-700"
                    >+</button>
                  </div>
                `
                : `
                  <button
                    ${isBusy || outOfStock ? 'disabled' : ''}
                    data-product-id="${pid}"
                    onclick="addToCart(this.dataset.productId)"
                    class="mt-auto w-full rounded-xl bg-black py-3 font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-black"
                  >${outOfStock ? 'Out of Stock' : isBusy ? 'Adding...' : 'Add to Cart'}</button>
                `
            }
          </div>
        </article>
      `;
    })
    .join('');
}

async function addToCart(id) {
  const key = `add-${id}`;
  if (pendingCartIds.has(key)) return;

  const p = products.find(x => String(x.id) === String(id));
  if (!p) return;

  if (typeof p.stock === 'number' && p.stock <= 0) {
    toast('This item is out of stock');
    return;
  }

  const existing = cart.find(x => String(x.productId) === String(p.id));
  if (existing) {
    toast('Item is already in your cart');
    return;
  }

  const item = {
    productId: p.id,
    sku: p.sku || `SKU-${100 + Number(p.id || 0)}`,
    name: p.name ?? p.title,
    title: p.name ?? p.title,
    price: Number(p.price),
    image: p.image,
    quantity: 1,
    custom: false
  };

  pendingCartIds.add(key);
  renderProducts();

  try {
    const r = await fetch(API_URL + '/cart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item)
    });
    if (!r.ok) throw Error();

    cart.push(normalizeCartItem(await r.json(), p));
    toast('Added to cart');
  } catch (e) {
    toast('Could not add item. Please try again.');
  } finally {
    pendingCartIds.delete(key);
    renderProducts();
    renderCart();
  }
}

async function changeQty(id, delta) {
  const key = String(id);
  if (pendingCartIds.has(key)) return;

  const item = cart.find(x => String(x.id) === key);
  if (!item) return;

  const qty = item.quantity + delta;
  if (qty < 1) return removeCart(id);

  const product = products.find(p => String(p.id) === String(item.productId));
  if (delta > 0 && typeof product?.stock === 'number' && qty > product.stock) {
    toast(`Only ${product.stock} left in stock`);
    return;
  }

  pendingCartIds.add(key);
  renderCart();
  renderProducts();

  try {
    const r = await fetch(API_URL + '/cart/' + encodeURIComponent(id), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity: qty })
    });
    if (!r.ok) throw Error();

    item.quantity = qty;
  } catch (e) {
    toast('Could not update quantity');
  } finally {
    pendingCartIds.delete(key);
    renderCart();
    renderProducts();
  }
}

async function removeCart(id) {
  const key = String(id);
  if (pendingCartIds.has(key)) return;

  pendingCartIds.add(key);
  renderCart();
  renderProducts();

  try {
    const r = await fetch(API_URL + '/cart/' + encodeURIComponent(id), { method: 'DELETE' });
    if (!r.ok) throw Error();

    cart = cart.filter(x => String(x.id) !== key);
  } catch (e) {
    toast('Could not remove item');
  } finally {
    pendingCartIds.delete(key);
    renderCart();
    renderProducts();
  }
}

function renderCart() {
  const count = cart.reduce((s, x) => s + x.quantity, 0);
  const total = cart.reduce((s, x) => s + x.price * x.quantity, 0);

  if ($('cartCount')) $('cartCount').textContent = count;
  if ($('cartTotal')) $('cartTotal').textContent = money(total);

  if (!$('cartItems')) return;
  $('cartItems').innerHTML = cart.length
    ? cart
        .map(x => {
          const isBusy = pendingCartIds.has(String(x.id));
          const safeId = escapeHtml(x.id);
          return `
            <div class="flex gap-3 rounded-xl border p-3 dark:border-gray-800">
              <img
                src="${escapeHtml(x.image)}"
                alt="${escapeHtml(x.title || x.name)}"
                class="h-16 w-16 rounded-lg object-cover"
                onerror="this.onerror=null;this.src='https://placehold.co/200x200?text=Nyx'"
              >
              <div class="min-w-0 flex-1">
                <p class="truncate font-semibold">${escapeHtml(x.title || x.name || 'Unnamed product')}</p>
                <p class="text-sm text-gray-500">${money(x.price)}</p>
                <div class="mt-2 flex items-center gap-2">
                  <button ${isBusy ? 'disabled' : ''} onclick="changeQty('${safeId}', -1)" class="rounded-lg border px-2 disabled:opacity-50">−</button>
                  <span>${x.quantity}</span>
                  <button ${isBusy ? 'disabled' : ''} onclick="changeQty('${safeId}', 1)" class="rounded-lg border px-2 disabled:opacity-50">+</button>
                  <button ${isBusy ? 'disabled' : ''} onclick="removeCart('${safeId}')" class="ml-auto text-sm text-red-500 disabled:opacity-50">Remove</button>
                </div>
              </div>
            </div>
          `;
        })
        .join('')
    : '<p class="py-12 text-center text-gray-500">Your cart is empty.</p>';
}

$('cartBtn')?.addEventListener('click', () => $('cartDrawer')?.classList.remove('hidden'));
$('closeCartBtn')?.addEventListener('click', () => $('cartDrawer')?.classList.add('hidden'));

$('checkoutBtn')?.addEventListener('click', () => {
  if (!cart.length) return toast('Your cart is empty');
  location.href = 'checkout.html';
});

$('quickWhatsappBtn')?.addEventListener('click', () => {
  if (!cart.length) return toast('Your cart is empty');
  const sub = cart.reduce((s, x) => s + x.price * x.quantity, 0);
  const deliveryFee = (window.STORE_CONFIG?.delivery?.flatFee ?? 2500);
  const orderCode = window.NyxWhatsApp?.generateWhatsAppOrderId() || ('WA-' + Date.now());
  const draftOrder = {
    id: orderCode,
    orderCode,
    items: cart.map(x => ({
      sku: x.sku,
      name: x.title || x.name,
      price: x.price,
      quantity: x.quantity,
      total: x.price * x.quantity
    })),
    subtotal: sub,
    deliveryFee,
    discount: 0,
    total: sub + deliveryFee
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
