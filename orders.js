// Nyx Store 3.0 — My Orders
// Receipts are stored in this browser with their per-order access tokens; each
// card re-reads the live order from the API. There is no account system, so a
// different device/browser will not see these orders (by design — see the docs).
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

function statusTone(order) {
  if (order.paymentStatus === 'paid') return 'text-green-600';
  return 'text-amber-600';
}

function card(order, token) {
  const date = order.createdAt ? new Date(order.createdAt).toLocaleString('en-NG') : '';
  const items = (order.items || [])
    .map(item => {
      const qty = Math.max(1, Number(item.quantity) || 1);
      return `
        <div class="flex justify-between py-1 text-sm">
          <span>${escapeHtml(item.name)} × ${qty}</span>
          <span>${money(item.total ?? (Number(item.price) || 0) * qty)}</span>
        </div>
      `;
    })
    .join('');

  return `
    <article class="rounded-2xl bg-white p-6 shadow-sm dark:bg-gray-900">
      <div class="flex flex-col justify-between gap-3 sm:flex-row">
        <div>
          <p class="text-sm text-gray-500">${escapeHtml(date)}</p>
          <h2 class="mt-1 text-xl font-black">${escapeHtml(order.orderCode || order.id)}</h2>
          <p class="text-sm text-gray-500">${escapeHtml(order.paymentMethod || '')}</p>
        </div>
        <div class="text-left sm:text-right">
          <p class="font-bold">${money(order.total)}</p>
          <p class="text-sm ${statusTone(order)}">${escapeHtml(order.status || 'Order placed')}</p>
        </div>
      </div>
      <div class="mt-5 border-t pt-4 dark:border-gray-800">${items}</div>
      <a href="success.html?orderId=${encodeURIComponent(order.id)}&token=${encodeURIComponent(token)}"
         class="mt-4 inline-block text-sm font-semibold underline">View receipt</a>
    </article>
  `;
}

function fallbackCard(receipt) {
  const date = receipt.createdAt ? new Date(receipt.createdAt).toLocaleString('en-NG') : '';
  return `
    <article class="rounded-2xl bg-white p-6 shadow-sm dark:bg-gray-900">
      <p class="text-sm text-gray-500">${escapeHtml(date)}</p>
      <h2 class="mt-1 text-xl font-black">${escapeHtml(receipt.orderCode || receipt.id)}</h2>
      <p class="text-sm text-gray-500">${escapeHtml(receipt.paymentMethod || '')} · ${money(receipt.total)}</p>
      <p class="mt-2 text-sm text-gray-500">Details are only available from the device that placed this order.</p>
    </article>
  `;
}

async function load() {
  const container = document.getElementById('orders');
  if (!container) return;

  const receipts = window.NyxOrders.list();
  if (!receipts.length) {
    container.innerHTML =
      '<div class="rounded-2xl bg-white p-10 text-center dark:bg-gray-900">No orders on this device yet.<br><a class="mt-3 inline-block font-bold underline" href="index.html">Start shopping</a></div>';
    return;
  }

  const rendered = await Promise.all(
    receipts.map(async receipt => {
      try {
        const response = await fetch(
          `${API_URL}/api/orders/${encodeURIComponent(receipt.id)}?token=${encodeURIComponent(receipt.token)}`
        );
        if (!response.ok) throw new Error('unavailable');
        const { order } = await response.json();
        return card(order, receipt.token);
      } catch {
        return fallbackCard(receipt);
      }
    })
  );

  container.innerHTML = rendered.join('');
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('clearHistory')?.addEventListener('click', () => {
    if (!window.confirm('Remove saved order receipts from this browser? Orders themselves are not deleted.')) return;
    window.NyxOrders.clear();
    load();
  });
  load();
});
