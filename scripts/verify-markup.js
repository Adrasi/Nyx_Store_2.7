#!/usr/bin/env node
// Manual verification that catalogue/cart markup carries data as inert
// attributes and never as inline handlers. Reproduces the stored-XSS check.
//
//   npm install --no-save jsdom
//   node scripts/verify-markup.js
//
// Kept out of `npm test` so the product has no runtime/DOM test dependency.
const fs = require('fs');
const path = require('path');

let JSDOM;
try {
  ({ JSDOM } = require('jsdom'));
} catch {
  console.error('This script needs jsdom: npm install --no-save jsdom');
  process.exit(1);
}

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, 'public', file), 'utf8');

// A product id an attacker could plant via a compromised/poisoned catalogue.
const maliciousId = "x1');window.__pwned=true;//";

const html = `<!doctype html><html><body>
<input id="searchInput"><select id="categoryFilter"></select><select id="sortSelect"></select>
<p id="status"></p><section id="productGrid"></section>
<span id="cartCount"></span><span id="cartTotal"></span><div id="cartItems"></div>
<aside id="cartDrawer" class="hidden"><button id="closeCartBtn"></button></aside>
<button id="cartBtn"></button><button id="checkoutBtn"></button><button id="quickWhatsappBtn"></button>
<div id="toast" class="hidden"></div>
</body></html>`;

const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost:3000/' });
const { window } = dom;

window.fetch = async () => ({
  ok: true,
  json: async () => [
    { id: maliciousId, sku: 'SKU-999', name: 'Evil', category: 'Test', price: 85000, stock: 5, rating: 4.7 }
  ]
});

for (const file of ['config.js', 'pricing.js', 'storage.js', 'whatsapp-checkout.js', 'script.js']) {
  window.eval(read(file));
}

(async () => {
  await window.load();

  const addButton = window.document.querySelector('[data-action="add"]');
  if (!addButton) throw new Error('product card did not render');

  // Put the poisoned id into the cart, then render the cart drawer.
  window.NyxCart.add({ id: maliciousId, name: 'Evil', price: 85000, sku: 'SKU-999' }, 1);
  window.syncCart(); // re-read storage and re-render both surfaces

  const qtyButton = window.document.querySelector('#cartItems [data-action="qty"]');
  if (!qtyButton) throw new Error('cart row did not render');

  const inlineHandlers = window.document.querySelectorAll('[onclick]').length;
  const roundTrips = qtyButton.dataset.productId === maliciousId;

  window.document.querySelectorAll('[data-action]').forEach(el =>
    el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  );
  await new Promise(resolve => setTimeout(resolve, 50));

  const executed = Boolean(window.__pwned);

  console.log('inline onclick handlers rendered :', inlineHandlers);
  console.log('data-product-id round-trips      :', roundTrips);
  console.log('script executed on click         :', executed);

  if (inlineHandlers !== 0 || !roundTrips || executed) {
    console.error('FAIL — markup is not safe');
    process.exit(1);
  }
  console.log('PASS — payload stayed inert, no handler injection');
})();
