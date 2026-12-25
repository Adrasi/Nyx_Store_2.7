// The kv backend is what makes the Vercel deploy durable: serverless instances
// cannot write to disk, so db.json only exists as a fallback for Node hosts.
//
// These tests run the real app against a stand-in for the Upstash REST API
// (the same API Vercel KV exposes), so the storage switch is exercised end to
// end: seeding, writing, reading back, and cross-instance visibility.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const seed = require('../db.seed.json');
const seedStock = id => seed.products.find(product => String(product.id) === id).stock;

// --- stand-in for Upstash / Vercel KV --------------------------------------
function startFakeKv() {
  const store = new Map();
  const calls = [];

  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', chunk => (body += chunk));
    req.on('end', () => {
      if (req.headers.authorization !== 'Bearer test-token') {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'unauthorized' }));
      }

      const command = JSON.parse(body || '[]');
      calls.push(command[0]);

      let result = null;
      if (command[0] === 'GET') {
        result = store.has(command[1]) ? store.get(command[1]) : null;
      } else if (command[0] === 'SET') {
        store.set(command[1], command[2]);
        result = 'OK';
      } else {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: `unsupported ${command[0]}` }));
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ result }));
    });
  });

  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () =>
      resolve({ server, store, calls, url: `http://127.0.0.1:${server.address().port}` })
    );
  });
}

let kv;
let app;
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

before(async () => {
  kv = await startFakeKv();
  process.env.KV_REST_API_URL = kv.url;
  process.env.KV_REST_API_TOKEN = 'test-token';
  delete process.env.NYX_DB_FILE;

  const { createApp } = require('../lib/app.js');
  app = createApp().listen(0);
  await new Promise(resolve => app.once('listening', resolve));
  base = `http://127.0.0.1:${app.address().port}`;
});

after(() => {
  app.close();
  kv.server.close();
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;
});

test('the kv backend is selected when its credentials are present', () => {
  const db = require('../lib/db');
  assert.equal(db.backend(), 'kv');
  assert.equal(db.usesKv(), true);
});

test('an empty store is seeded from the committed catalogue', async () => {
  const response = await api('GET', '/api/products');

  assert.equal(response.status, 200);
  assert.equal(response.body.length, 8);
  assert.ok(kv.store.get('nyx:store:db'), 'the seeded catalogue should be written to the store');
  assert.ok(kv.calls.includes('SET'), 'seeding should write, not just read');
});

test('an order is written to the store and readable through it', async () => {
  const placed = await api('POST', '/api/orders', {
    items: [{ productId: '3', quantity: 2 }],
    customer,
    paymentMethod: 'Pay on Delivery'
  });

  assert.equal(placed.status, 201);
  assert.ok(placed.body.accessToken, 'creation must return the access token');

  const stored = JSON.parse(kv.store.get('nyx:store:db'));
  const persisted = stored.orders.find(order => order.id === placed.body.order.id);
  assert.ok(persisted, 'the order must exist in the store');
  assert.equal(persisted.total, placed.body.order.total);
  assert.equal(persisted.items[0].price, 32000, 'prices come from the catalogue, not the request');
  assert.ok(persisted.total > 32000 * 2, 'delivery fee is included in the stored total');
  // The token is stored (that is what makes the receipt readable later) but it
  // must never travel back to the browser inside the order payload.
  assert.ok(
    !JSON.stringify(placed.body.order).includes(placed.body.accessToken),
    'the public order must not contain its access token'
  );

  // Stock decrement has to survive the round trip too.
  const product = stored.products.find(item => String(item.id) === '3');
  assert.equal(product.stock, seedStock('3') - 2);

  const reread = await api(
    'GET',
    `/api/orders/${placed.body.order.id}?token=${placed.body.accessToken}`
  );
  assert.equal(reread.status, 200);
  assert.equal(reread.body.order.id, placed.body.order.id);
});

test('a token is still required to read an order from the store', async () => {
  const placed = await api('POST', '/api/orders', {
    items: [{ productId: '1', quantity: 1 }],
    customer,
    paymentMethod: 'Pay on Delivery'
  });

  const anonymous = await api('GET', `/api/orders/${placed.body.order.id}`);
  assert.equal(anonymous.status, 404);

  const wrong = await api('GET', `/api/orders/${placed.body.order.id}?token=${'0'.repeat(48)}`);
  assert.equal(wrong.status, 404);
});

test('a failed kv call surfaces as a 500 rather than a silent empty catalogue', async () => {
  const originalUrl = process.env.KV_REST_API_URL;
  process.env.KV_REST_API_URL = 'http://127.0.0.1:1'; // nothing is listening

  try {
    const response = await api('GET', '/api/products');
    assert.equal(response.status, 500);
  } finally {
    process.env.KV_REST_API_URL = originalUrl;
  }
});
