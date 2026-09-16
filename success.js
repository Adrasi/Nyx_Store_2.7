// API_URL now comes from config.js (loaded before this file)

const money = n =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0
  }).format(Number(n) || 0);

async function load() {
  const id = new URLSearchParams(location.search).get('orderId');
  let order;

  try {
    if (id) {
      const r = await fetch(API_URL + '/orders/' + encodeURIComponent(id));
      if (r.ok) order = await r.json();
    }
  } catch (e) {
    // ignore — fall back to localStorage below
  }

  if (!order) {
    try {
      order = JSON.parse(localStorage.getItem('nyxLastOrder') || 'null');
    } catch (e) {
      // ignore — order stays undefined
    }
  }

  if (!order) {
    const user = JSON.parse(localStorage.getItem('nyxCurrentUser') || 'null');
    const name = user?.name || 'Nyx';
    const greeting = document.getElementById('successGreeting');
    if (greeting) greeting.textContent = `Order Successful, ${name}!`;

    document.getElementById('orderId').textContent = 'Unavailable';
    return;
  }

  const user = JSON.parse(localStorage.getItem('nyxCurrentUser') || 'null');
  const name = order.userName || order.customer?.name || user?.name || 'Nyx';
  const greeting = document.getElementById('successGreeting');
  if (greeting) greeting.textContent = `Order Successful, ${name}!`;

  document.getElementById('orderId').textContent = '#' + order.id;
  document.getElementById('paymentMethod').textContent = order.paymentMethod || '—';
  document.getElementById('orderStatus').textContent = order.status || 'Order placed';
  document.getElementById('orderTotal').textContent = money(order.total);

  document.getElementById('orderItems').innerHTML = (order.items || [])
    .map(
      x => `
        <div class="flex justify-between border-b pb-3">
          <span>${x.name || x.title || 'Unnamed product'} × ${x.quantity || 1}</span>
          <b>${money(x.total)}</b>
        </div>
      `
    )
    .join('');
}

load();
