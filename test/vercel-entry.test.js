// The Vercel deployment must behave exactly like the Node server: public/ is
// served as static assets, and every /api/* request (however Vercel hands the
// path over) reaches the same Express app.
//
// api/[...path].js is invoked with a plain (req, res) pair, so it can be tested
// without Vercel: mount it in an http server and drive it with fetch.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const tmpDb = path.join(os.tmpdir(), `nyx-vercel-entry-${process.pid}.json`);
fs.copyFileSync(path.join(__dirname, '..', 'db.seed.json'), tmpDb);
process.env.NYX_DB_FILE = tmpDb;
delete process.env.PAYSTACK_SECRET_KEY;
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;

const handler = require('../api/[...path].js');

let server;
let base;

before(async () => {
  // Exactly how Vercel calls a function: hand it the raw req/res.
  server = http.createServer((req, res) => handler(req, res));
  server.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  fs.rmSync(tmpDb, { force: true });
});

test('the function entry point is a request handler, not a module export of helpers', () => {
  assert.equal(typeof handler, 'function');
  assert.equal(handler.length, 2, 'a Vercel function takes (req, res)');
});

test('the storefront and API are served by the same function', async () => {
  const home = await fetch(base + '/');
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Nyx/);

  const products = await fetch(base + '/api/products');
  assert.equal(products.status, 200);
  assert.equal((await products.json()).length, 8);

  const health = await fetch(base + '/health');
  assert.equal(health.status, 200);
  const status = await health.json();
  assert.equal(status.status, 'ok');
  assert.equal(status.version, require('../package.json').version);
  assert.ok(['file', 'kv'].includes(status.storage));
});

test('assets resolve from public/ and private files stay unreachable', async () => {
  for (const asset of ['/tailwind.css', '/script.js', '/config.js', '/pricing.js']) {
    const response = await fetch(base + asset);
    assert.equal(response.status, 200, `${asset} should be served`);
  }

  for (const secret of ['/db.json', '/db.seed.json', '/package.json', '/lib/db.js', '/.env']) {
    const response = await fetch(base + secret);
    assert.equal(response.status, 404, `${secret} must not be served`);
  }
});

test('an order created through the function can be read back with its token', async () => {
  const placed = await fetch(base + '/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ productId: '3', quantity: 1 }],
      customer: {
        name: 'Ada Obi',
        email: 'ada@example.com',
        phone: '08031234567',
        address: '4 Allen Avenue',
        city: 'Lagos'
      },
      paymentMethod: 'Pay on Delivery'
    })
  });

  assert.equal(placed.status, 201);
  const body = await placed.json();

  const anonymous = await fetch(base + `/api/orders/${body.order.id}`);
  assert.equal(anonymous.status, 404);

  const owned = await fetch(base + `/api/orders/${body.order.id}?token=${body.accessToken}`);
  assert.equal(owned.status, 200);
  assert.equal((await owned.json()).order.id, body.order.id);
});

test('a rewritten request path is rebuilt from the catch-all segment', async () => {
  // When Vercel rewrites /api/products to the function, req.query.path carries
  // the original segments. The wrapper must restore the real URL so Express
  // matches its route instead of falling through to the static/404 handler.
  const rewritten = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    req.query = { path: url.pathname.split('/').filter(Boolean).slice(1) };
    req.url = `/api/[...path]${url.search}`;
    handler(req, res);
  });

  rewritten.listen(0, '127.0.0.1');
  await new Promise(resolve => rewritten.once('listening', resolve));

  try {
    const response = await fetch(`http://127.0.0.1:${rewritten.address().port}/api/products`);
    assert.equal(response.status, 200);
    const products = await response.json();
    assert.equal(products.length, 8);
  } finally {
    rewritten.close();
  }
});
