// API_URL now comes from config.js (loaded before this file)

let products = [];
let cart = [];
let category = 'all';

const $ = id => document.getElementById(id);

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
  return {
    id: item.id,
    productId: item.productId ?? product?.id ?? item.id,
    name: item.name ?? item.title ?? product?.name ?? product?.title ?? 'Unnamed product',
    title: item.title ?? item.name ?? product?.name ?? product?.title ?? 'Unnamed product',
    price: Number(item.price ?? product?.price ?? 0),
    image: item.image ?? product?.image ?? '',
    quantity: Math.max(1, Number(item.quantity ?? item.qty ?? 1)),
    custom: Boolean(item.custom)
  };
}

async function load() {
  try {
    const [p, c] = await Promise.all([fetch(API_URL + '/products'), fetch(API_URL + '/cart')]);
    if (!p.ok || !c.ok) throw Error('Server unavailable');

    products = await p.json();
    cart = (await c.json()).map(x =>
      normalizeCartItem(x, products.find(p => String(p.id) === String(x.productId)))
    );

    buildCategories();
    renderProducts();
    renderCart();
  } catch (e) {
    console.error(e);
    $('status').textContent = 'Could not connect to JSON Server. Run: npx json-server --watch data.json --port 3000';
  }
}

function buildCategories() {
  const cats = [...new Set(products.map(p => p.category).filter(Boolean))];
  $('categoryFilter').innerHTML =
    '<option value="all">All categories</option>' +
    cats.map(c => `<option value="${c}">${c}</option>`).join('');
}

function renderProducts() {
  const q = ($('searchInput')?.value || '').toLowerCase();

  let list = products.filter(
    p =>
      (category === 'all' || p.category === category) &&
      (p.name || p.title || '').toLowerCase().includes(q)
  );

  const sort = $('sortSelect').value;
  if (sort === 'low') list.sort((a, b) => a.price - b.price);
  if (sort === 'high') list.sort((a, b) => b.price - a.price);
  if (sort === 'rating') list.sort((a, b) => (b.rating || 0) - (a.rating || 0));

  $('status').classList.toggle('hidden', list.length > 0);
  $('status').textContent = list.length ? '' : 'No products found.';

  $('productGrid').innerHTML = list
    .map(p => {
      const cartItem = cart.find(x => String(x.productId) === String(p.id));
      return `
        <article class="flex h-full flex-col overflow-hidden rounded-2xl border bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <img
            src="${p.image}"
            alt="${p.name || p.title}"
            class="h-56 w-full object-cover"
            onerror="this.src='https://placehold.co/800x600?text=Nyx+Store'"
          >
          <div class="flex flex-1 flex-col p-4">
            <p class="text-xs uppercase tracking-widest text-gray-500">${p.category || ''}</p>
            <h2 class="mt-1 font-bold">${p.name || p.title}</h2>
            <p class="mt-2 text-sm text-gray-500">${p.description || ''}</p>
            <div class="mt-4 flex items-center justify-between">
              <b>${money(p.price)}</b>
              <span class="text-sm">★ ${p.rating ?? '—'}</span>
            </div>
            ${
              cartItem
                ? `
                  <div class="mt-auto flex items-center justify-between rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
                    <button onclick="changeQty('${cartItem.id}',-1)" class="h-10 w-10 rounded-lg font-bold hover:bg-white dark:hover:bg-gray-700">−</button>
                    <span class="font-semibold">${cartItem.quantity} in cart</span>
                    <button onclick="changeQty('${cartItem.id}',1)" class="h-10 w-10 rounded-lg font-bold hover:bg-white dark:hover:bg-gray-700">+</button>
                  </div>
                `
                : `
                  <button
                    data-product-id="${p.id}"
                    onclick="addToCart(this.dataset.productId)"
                    class="mt-auto w-full rounded-xl bg-black py-3 font-semibold text-white dark:bg-white dark:text-black"
                  >Add to Cart</button>
                `
            }
          </div>
        </article>
      `;
    })
    .join('');
}

async function addToCart(id) {
  const p = products.find(x => String(x.id) === String(id));
  if (!p) return;

  const existing = cart.find(x => String(x.productId) === String(p.id));
  if (existing) {
    toast('Item is already in your cart');
    return;
  }

  const item = {
    productId: p.id,
    name: p.name ?? p.title,
    title: p.name ?? p.title,
    price: Number(p.price),
    image: p.image,
    quantity: 1,
    custom: false
  };

  try {
    const r = await fetch(API_URL + '/cart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item)
    });
    if (!r.ok) throw Error();

    cart.push(normalizeCartItem(await r.json(), p));
    renderProducts();
    renderCart();
    toast('Added to cart');
  } catch (e) {
    toast('Could not add item. Is JSON Server running?');
  }
}

async function changeQty(id, delta) {
  const item = cart.find(x => String(x.id) === String(id));
  if (!item) return;

  const qty = item.quantity + delta;
  if (qty < 1) return removeCart(id);

  try {
    const r = await fetch(API_URL + '/cart/' + encodeURIComponent(id), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity: qty })
    });
    if (!r.ok) throw Error();

    item.quantity = qty;
    renderCart();
    renderProducts();
  } catch (e) {
    toast('Could not update quantity');
  }
}

async function removeCart(id) {
  try {
    const r = await fetch(API_URL + '/cart/' + encodeURIComponent(id), { method: 'DELETE' });
    if (!r.ok) throw Error();

    cart = cart.filter(x => String(x.id) !== String(id));
    renderCart();
    renderProducts();
  } catch (e) {
    toast('Could not remove item');
  }
}

function renderCart() {
  const count = cart.reduce((s, x) => s + x.quantity, 0);
  const total = cart.reduce((s, x) => s + x.price * x.quantity, 0);

  $('cartCount').textContent = count;
  $('cartTotal').textContent = money(total);

  $('cartItems').innerHTML = cart.length
    ? cart
        .map(
          x => `
            <div class="flex gap-3 rounded-xl border p-3 dark:border-gray-800">
              <img src="${x.image}" class="h-16 w-16 rounded-lg object-cover">
              <div class="min-w-0 flex-1">
                <p class="truncate font-semibold">${x.title || x.name || 'Unnamed product'}</p>
                <p class="text-sm text-gray-500">${money(x.price)}</p>
                <div class="mt-2 flex items-center gap-2">
                  <button onclick="changeQty('${x.id}',-1)" class="rounded-lg border px-2">−</button>
                  <span>${x.quantity}</span>
                  <button onclick="changeQty('${x.id}',1)" class="rounded-lg border px-2">+</button>
                  <button onclick="removeCart('${x.id}')" class="ml-auto text-sm text-red-500">Remove</button>
                </div>
              </div>
            </div>
          `
        )
        .join('')
    : '<p class="py-12 text-center text-gray-500">Your cart is empty.</p>';
}

$('cartBtn').onclick = () => {
  $('cartDrawer').classList.remove('hidden');
};

$('closeCartBtn').onclick = () => {
  $('cartDrawer').classList.add('hidden');
};

$('checkoutBtn').onclick = () => {
  if (!cart.length) return toast('Your cart is empty');
  location.href = 'checkout.html';
};

$('searchInput').oninput = renderProducts;

$('categoryFilter').onchange = e => {
  category = e.target.value;
  renderProducts();
};

$('sortSelect').onchange = renderProducts;

document.addEventListener('DOMContentLoaded', load);
