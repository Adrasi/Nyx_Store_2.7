// Nyx Store 3.0 — Order receipt
// Reads one order from the API using its per-order access token. Without a
// matching token the API answers 404, so receipt URLs are not enumerable.
// Load after config.js -> pricing.js -> storage.js.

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

function receiptTarget() {
  const params = new URLSearchParams(location.search);
  const id = params.get('orderId');
  const token = params.get('token');
  if (id && token) return { id, token };

  // Fall back to the most recent receipt saved in this browser.
  const recent = window.NyxOrders?.list?.()[0];
  return recent ? { id: recent.id, token: recent.token } : null;
}

function show(id, token) {
  const greeting = document.getElementById('successGreeting');
  return fetch(`${API_URL}/api/orders/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`)
    .then(response => {
      if (!response.ok) throw new Error('not-found');
      return response.json();
    })
    .then(({ order }) => {
      const name = order.customer?.name || 'there';
      if (greeting) greeting.textContent = `Order Successful, ${name}!`;

      const set = (elementId, value) => {
        const el = document.getElementById(elementId);
        if (el) el.textContent = value;
      };

      set('orderId', order.orderCode || order.id);
      set('paymentMethod', order.paymentMethod || '—');
      set('orderStatus', order.status || 'Order placed');
      set('orderTotal', money(order.total));

      const note = document.getElementById('paymentNote');
      if (note) {
        const pending = order.paymentStatus !== 'paid';
        note.classList.toggle('hidden', !pending);
        note.textContent = pending
          ? order.paymentMethod === 'Paystack'
            ? `Payment is unconfirmed. Keep this reference: ${order.orderCode}. We will confirm it before dispatch.`
            : `Payment is due on delivery or by transfer. Quote ${order.orderCode} in your transfer reference.`
          : '';
      }

      const itemsEl = document.getElementById('orderItems');
      if (itemsEl) {
        itemsEl.innerHTML = (order.items || [])
          .map(item => {
            const qty = Math.max(1, Number(item.quantity) || 1);
            const lineTotal = item.total ?? (Number(item.price) || 0) * qty;
            return `
              <div class="flex justify-between border-b pb-3">
                <span>${escapeHtml(item.name)} × ${qty}</span>
                <b>${money(lineTotal)}</b>
              </div>
            `;
          })
          .join('');
      }
    })
    .catch(() => {
      if (greeting) greeting.textContent = 'Order details unavailable';
      const status = document.getElementById('orderStatus');
      if (status) status.textContent = 'This receipt link is incomplete or expired.';
      const note = document.getElementById('paymentNote');
      if (note) {
        note.classList.remove('hidden');
        note.textContent = 'Open the link from your confirmation message, or contact support with your order ID.';
      }
    });
}

const target = window.NyxOrders ? receiptTarget() : null;
if (target) {
  show(target.id, target.token);
} else {
  const greeting = document.getElementById('successGreeting');
  if (greeting) greeting.textContent = 'No recent order found';
}
