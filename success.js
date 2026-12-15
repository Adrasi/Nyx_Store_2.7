// API_URL now comes from config.js (loaded before this file)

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

function readCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem('nyxCurrentUser') || 'null');
  } catch {
    return null;
  }
}

async function load() {
  const id = new URLSearchParams(location.search).get('orderId');
  let order;

  try {
    if (id) {
      const r = await fetch(API_URL + '/orders/' + encodeURIComponent(id));
      if (r.ok) order = await r.json();
    }
  } catch {
    // ignore — fall back to localStorage below
  }

  if (!order) {
    try {
      order = JSON.parse(localStorage.getItem('nyxLastOrder') || 'null');
    } catch {
      // ignore — order stays undefined
    }
  }

  const user = readCurrentUser();

  if (!order) {
    const name = user?.name || 'Nyx';
    const greeting = document.getElementById('successGreeting');
    if (greeting) greeting.textContent = `Order Successful, ${name}!`;

    const orderIdEl = document.getElementById('orderId');
    if (orderIdEl) orderIdEl.textContent = 'Unavailable';
    return;
  }

  const name = order.userName || order.customer?.name || user?.name || 'Nyx';
  const greeting = document.getElementById('successGreeting');
  if (greeting) greeting.textContent = `Order Successful, ${name}!`;

  if (document.getElementById('orderId')) {
    document.getElementById('orderId').textContent = '#' + order.id;
  }
  if (document.getElementById('paymentMethod')) {
    document.getElementById('paymentMethod').textContent = order.paymentMethod || '—';
  }
  if (document.getElementById('orderStatus')) {
    document.getElementById('orderStatus').textContent = order.status || 'Order placed';
  }
  if (document.getElementById('orderTotal')) {
    document.getElementById('orderTotal').textContent = money(order.total);
  }

  const itemsEl = document.getElementById('orderItems');
  if (itemsEl) {
    itemsEl.innerHTML = (order.items || [])
      .map(x => {
        const qty = Math.max(1, Number(x.quantity) || 1);
        const lineTotal = x.total ?? (Number(x.price) || 0) * qty;
        const itemName = escapeHtml(x.name || x.title || 'Unnamed product');
        return `
          <div class="flex justify-between border-b pb-3">
            <span>${itemName} × ${qty}</span>
            <b>${money(lineTotal)}</b>
          </div>
        `;
      })
      .join('');
  }
}

load();
