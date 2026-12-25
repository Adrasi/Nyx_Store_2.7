// End-to-end API tests against a real server instance and a throwaway database.
// These are the guarantees the storefront now depends on:
//   - prices/totals are decided by the server, not the browser
//   - stock is checked and decremented atomically
//   - order receipts are unreadable without their access token
//   - the old open CRUD surface (/users, /cart, product writes) is gone
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmpDb = path.join(os.tmpdir(), `nyx-api-test-${process.pid}.json`);
fs.copyFileSync(path.join(__dirname, '..', 'db.seed.json'), tmpDb);
process.env.NYX_DB_FILE = tmpDb;
delete process.env.PAYSTACK_SECRET_KEY;

const { createApp } = require('../lib/app.js');

let server;
let base;

const customer = {
  name: 'Ada Obi',
  email: 'ada@example.com',
  phone: '08031234567',
  address: '4 Allen Avenue',
  city: 'Lagos'
};

async function api(method, endpoint, body) {
  const response = await fetch(base + endpoint, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  let json = null;
  try {
    json = await response.json();
  } catch {
    /* not JSON */
  }
  return { status: response.status, body: json };
}

function order(payload) {
  return api('POST', '/api/orders', {
    items: [{ productId: '3', quantity: 1 }],
    customer,
    paymentMethod: 'Pay on Delivery',
    ...payload
  });
}

before(async () => {
  server = createApp().listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  fs.rmSync(tmpDb, { force: true });
});

test('catalogue is public and exposes only storefront fields', async () => {
  const { status, body } = await api('GET', '/api/products');

  assert.equal(status, 200);
  assert.ok(Array.isArray(body) && body.length >= 8);
  assert.ok(body.every(p => typeof p.price === 'number' && typeof p.stock === 'number'));
  // Internal/ops fields and any credential-ish data must not ship to the browser.
  for (const product of body) {
    assert.equal(product.reorder_point, undefined);
    assert.equal(product.passwordHash, undefined);
  }
});

test('client-supplied prices, totals and payment status are ignored', async () => {
  const { status, body } = await order({
    items: [{ productId: '1', quantity: 1, price: 1, total: 1 }],
    total: 1,
    subtotal: 1,
    deliveryFee: 0,
    paymentStatus: 'paid'
  });

  assert.equal(status, 201);
  assert.equal(body.order.subtotal, 85000, 'price must come from the catalogue');
  assert.equal(body.order.deliveryFee, 2500);
  assert.equal(body.order.total, 87500);
  assert.equal(body.order.paymentStatus, 'pending', 'browser cannot declare payment');
  assert.ok(body.accessToken && body.accessToken.length >= 32);
  assert.equal(body.order.accessToken, undefined, 'token must not appear inside the order');
});

test('promo code and free-delivery threshold are applied server-side', async () => {
  const { status, body } = await order({
    items: [
      { productId: '2', quantity: 1 },
      { productId: '4', quantity: 1 }
    ],
    promoCode: 'nyx10',
    paymentMethod: 'WhatsApp Checkout'
  });

  assert.equal(status, 201);
  assert.equal(body.order.subtotal, 113000); // 65,000 + 48,000
  assert.equal(body.order.discount, 11300);
  assert.equal(body.order.deliveryFee, 0, 'free delivery above the threshold');
  assert.equal(body.order.total, 101700);
  assert.equal(body.order.promoCode, 'NYX10');
});

test('stock is decremented by the order and never goes negative', async () => {
  const before = (await api('GET', '/api/products')).body.find(p => p.id === '6');

  const { status } = await order({ items: [{ productId: '6', quantity: 2 }] });
  assert.equal(status, 201);

  const after = (await api('GET', '/api/products')).body.find(p => p.id === '6');
  assert.equal(after.stock, before.stock - 2);
});

test('over-stock orders are rejected with details and leave stock untouched', async () => {
  const before = (await api('GET', '/api/products')).body.find(p => p.id === '5');

  const { status, body } = await order({ items: [{ productId: '5', quantity: before.stock + 5 }] });

  assert.equal(status, 409);
  assert.equal(body.details.stock[0].productId, '5');
  assert.equal(body.details.stock[0].available, before.stock);

  const after = (await api('GET', '/api/products')).body.find(p => p.id === '5');
  assert.equal(after.stock, before.stock);
});

test('invalid orders are rejected', async () => {
  const missingCustomer = await api('POST', '/api/orders', {
    items: [{ productId: '1', quantity: 1 }],
    customer: { name: 'Ada' },
    paymentMethod: 'Pay on Delivery'
  });
  assert.equal(missingCustomer.status, 400);
  assert.ok(missingCustomer.body.details.fields.includes('email'));

  const badEmail = await order({ customer: { ...customer, email: 'not-an-email' } });
  assert.equal(badEmail.status, 400);

  const unknownMethod = await order({ paymentMethod: 'Cash on the moon' });
  assert.equal(unknownMethod.status, 400);

  const duplicate = await order({
    items: [
      { productId: '1', quantity: 1 },
      { productId: '1', quantity: 1 }
    ]
  });
  assert.equal(duplicate.status, 400);

  const unknownProduct = await order({ items: [{ productId: 'does-not-exist', quantity: 1 }] });
  assert.equal(unknownProduct.status, 400);

  const emptyCart = await order({ items: [] });
  assert.equal(emptyCart.status, 400);

  const fractionalQty = await order({ items: [{ productId: '1', quantity: 1.5 }] });
  assert.equal(fractionalQty.status, 400);
});

test('a receipt is unreadable without its access token', async () => {
  const created = await order({ items: [{ productId: '7', quantity: 1 }] });
  const { order: placed, accessToken } = created.body;

  const anonymous = await api('GET', `/api/orders/${placed.id}`);
  assert.equal(anonymous.status, 404, 'ids must not be probeable');

  const wrongToken = await api('GET', `/api/orders/${placed.id}?token=${'0'.repeat(48)}`);
  assert.equal(wrongToken.status, 404);

  const owned = await api('GET', `/api/orders/${placed.id}?token=${accessToken}`);
  assert.equal(owned.status, 200);
  assert.equal(owned.body.order.id, placed.id);
  assert.equal(owned.body.order.accessToken, undefined);
  assert.equal(owned.body.order.customer.phone, customer.phone);
});

test('the previous open CRUD surface is gone', async () => {
  assert.equal((await api('GET', '/users')).status, 404);
  assert.equal((await api('GET', '/api/users')).status, 404);
  assert.equal((await api('POST', '/cart', { productId: '1' })).status, 404);
  assert.equal((await api('GET', '/cart')).status, 404);
  assert.equal((await api('GET', '/orders')).status, 404);
  assert.equal((await api('PATCH', '/api/products/1', { price: 1 })).status, 404);
  assert.equal((await api('DELETE', '/api/products/1')).status, 404);
});

test('static hosting refuses databases, source files and env files', async () => {
  for (const file of ['/db.json', '/db.seed.json', '/package.json', '/bin/server.js', '/.env', '/lib/orders.js', '/README.md']) {
    const response = await fetch(base + file);
    assert.equal(response.status, 404, `${file} should not be served`);
  }
  for (const file of ['/', '/index.html', '/checkout.html', '/tailwind.css', '/storage.js']) {
    const response = await fetch(base + file);
    assert.equal(response.status, 200, `${file} should be served`);
  }
});

test('card verification is refused while no secret key is configured', async () => {
  const created = await order({ items: [{ productId: '8', quantity: 1 }], paymentMethod: 'Paystack' });
  const { order: placed, accessToken } = created.body;

  const noToken = await api('POST', '/api/payments/verify', { orderId: placed.id, reference: 'x' });
  assert.equal(noToken.status, 404);

  const result = await api('POST', '/api/payments/verify', {
    orderId: placed.id,
    reference: placed.orderCode,
    token: accessToken,
    // A client trying to shortcut the check:
    status: 'success',
    paymentStatus: 'paid'
  });

  assert.equal(result.status, 503);
  assert.equal(result.body.code, 'NOT_CONFIGURED');

  const reread = await api('GET', `/api/orders/${placed.id}?token=${accessToken}`);
  assert.equal(reread.body.order.paymentStatus, 'pending', 'order must stay pending');
});

test('reconcile-preview validates and caps its payload', async () => {
  assert.equal((await api('POST', '/reconcile-preview', { orders: 'nope' })).status, 400);

  const tooMany = Array.from({ length: 5001 }, (_, i) => ({ Order_ID: `WA-${i}`, Order_Total: 1000 }));
  assert.equal((await api('POST', '/reconcile-preview', { orders: tooMany, csvTransactions: [] })).status, 413);

  const ok = await api('POST', '/reconcile-preview', {
    orders: [{ Order_ID: 'WA-1', Order_Total: 34500, Payment_Ref: 'T1' }],
    csvTransactions: [{ reference: 'T1', gross_amount: 34500, fee: 250 }]
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.results[0].Match_Status, 'MATCHED');
});
