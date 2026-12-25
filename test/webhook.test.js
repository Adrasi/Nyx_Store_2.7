// Paystack webhook tests: signature verification, settlement, and idempotency.
// A customer who pays and closes the tab must still end up with a paid order.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SECRET = 'sk_test_webhook_signing_secret';
const tmpDb = path.join(os.tmpdir(), `nyx-webhook-test-${process.pid}.json`);

fs.copyFileSync(path.join(__dirname, '..', 'db.seed.json'), tmpDb);
process.env.NYX_DB_FILE = tmpDb;
process.env.PAYSTACK_SECRET_KEY = SECRET;

const { createApp } = require('../lib/app.js');

let server;
let base;

const customer = {
  name: 'Chidi Okeke',
  email: 'chidi@example.com',
  phone: '08099887766',
  address: '12 Marina',
  city: 'Lagos'
};

function sign(rawBody, secret = SECRET) {
  return crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
}

async function postWebhook(event, { signature, secret } = {}) {
  const raw = JSON.stringify(event);
  const response = await fetch(base + '/api/payments/paystack/webhook', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(signature === null ? {} : { 'x-paystack-signature': signature ?? sign(raw, secret) })
    },
    body: raw
  });
  let body = null;
  try {
    body = await response.json();
  } catch {
    /* ignore */
  }
  return { status: response.status, body };
}

async function newCardOrder() {
  const response = await fetch(base + '/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ productId: '1', quantity: 1 }],
      customer,
      paymentMethod: 'Paystack'
    })
  });
  const body = await response.json();
  return body;
}

async function readOrder(id, token) {
  const response = await fetch(`${base}/api/orders/${id}?token=${token}`);
  const body = await response.json();
  return body.order;
}

before(async () => {
  server = createApp().listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  fs.rmSync(tmpDb, { force: true });
  delete process.env.PAYSTACK_SECRET_KEY;
});

test('unsigned or badly signed webhooks are rejected', async () => {
  const { order, accessToken } = await newCardOrder();
  const event = {
    event: 'charge.success',
    data: { reference: order.orderCode, amount: order.total * 100, currency: 'NGN' }
  };

  assert.equal((await postWebhook(event, { signature: null })).status, 401);
  assert.equal((await postWebhook(event, { signature: 'deadbeef' })).status, 401);
  assert.equal((await postWebhook(event, { secret: 'sk_wrong_key' })).status, 401);

  // None of the rejected attempts may have touched the order.
  const reread = await readOrder(order.id, accessToken);
  assert.equal(reread.paymentStatus, 'pending');
});

test('a valid charge.success settles the order', async () => {
  const created = await newCardOrder();
  const { order, accessToken } = created;

  const result = await postWebhook({
    event: 'charge.success',
    data: { reference: order.orderCode, amount: order.total * 100, currency: 'NGN', status: 'success' }
  });

  assert.equal(result.status, 200);
  assert.equal(result.body.result, 'SETTLED');
  assert.equal(result.body.orderId, order.id);

  const settled = await readOrder(order.id, accessToken);
  assert.equal(settled.paymentStatus, 'paid');
  assert.equal(settled.status, 'Payment successful');
  assert.equal(settled.paymentReference, order.orderCode);
});

test('replaying the same webhook is idempotent', async () => {
  const { order, accessToken } = await newCardOrder();
  const event = {
    event: 'charge.success',
    data: { reference: order.orderCode, amount: order.total * 100, currency: 'NGN' }
  };

  assert.equal((await postWebhook(event)).body.result, 'SETTLED');
  assert.equal((await postWebhook(event)).body.result, 'ALREADY_PAID');

  const settled = await readOrder(order.id, accessToken);
  assert.equal(settled.paymentStatus, 'paid');
});

test('an underpaid charge is acknowledged but does not settle the order', async () => {
  const { order, accessToken } = await newCardOrder();

  const result = await postWebhook({
    event: 'charge.success',
    data: { reference: order.orderCode, amount: 100, currency: 'NGN' }
  });

  assert.equal(result.status, 200, 'authentic events are acknowledged so Paystack stops retrying');
  assert.equal(result.body.result, 'AMOUNT_MISMATCH');

  const reread = await readOrder(order.id, accessToken);
  assert.equal(reread.paymentStatus, 'pending');
});

test('a non-NGN charge does not settle the order', async () => {
  const { order, accessToken } = await newCardOrder();

  const result = await postWebhook({
    event: 'charge.success',
    data: { reference: order.orderCode, amount: order.total * 100, currency: 'USD' }
  });

  assert.equal(result.body.result, 'CURRENCY_MISMATCH');
  assert.equal((await readOrder(order.id, accessToken)).paymentStatus, 'pending');
});

test('unknown references and unrelated events are acknowledged without side effects', async () => {
  const unknown = await postWebhook({
    event: 'charge.success',
    data: { reference: 'CARD-19700101-0000', amount: 5000, currency: 'NGN' }
  });
  assert.equal(unknown.status, 200);
  assert.equal(unknown.body.result, 'UNKNOWN_ORDER');

  const other = await postWebhook({ event: 'transfer.success', data: { reference: 'x' } });
  assert.equal(other.status, 200);
  assert.equal(other.body.ignored, 'transfer.success');
});

test('the webhook refuses to run without a configured secret key', async () => {
  const previous = process.env.PAYSTACK_SECRET_KEY;
  delete process.env.PAYSTACK_SECRET_KEY;

  try {
    const result = await postWebhook({ event: 'charge.success', data: { reference: 'x', amount: 1 } });
    assert.equal(result.status, 503);
  } finally {
    process.env.PAYSTACK_SECRET_KEY = previous;
  }
});
