// Nyx Store 3.0 — API + static host
//
// Replaces the open json-server router with a small set of explicit endpoints:
// the catalogue is public and read-only, orders can only be created through
// server-side pricing, and an order can only be read by a holder of its token.
const path = require('path');
const express = require('express');

const pkg = require('../package.json');

const db = require('./db');
const { reconcileOrders } = require('./reconcile-csv');
const ordersApi = require('./orders');
const { verifyPaystackPayment, verifyWebhookSignature } = require('./paystack');

const { ApiError, publicOrder, tokenMatches, createOrderIn, settlePaymentIn } = ordersApi;

// Repository root (lib/..) and the directory Vercel serves as static assets.
const APP_ROOT = path.join(__dirname, '..');
const PUBLIC_DIR = path.join(APP_ROOT, 'public');

// Static hosting is an allowlist: only these files are ever served. Anything
// new has to be added deliberately, so a stray .md/db/tmp file cannot leak.
const PUBLIC_FILES = new Set([
  'index.html',
  'checkout.html',
  'success.html',
  'orders.html',
  'config.js',
  'pricing.js',
  'storage.js',
  'theme.js',
  'whatsapp-checkout.js',
  'script.js',
  'checkout.js',
  'success.js',
  'orders.js',
  'tailwind.css'
]);

const PAYMENT_METHODS = ordersApi.PAYMENT_METHODS;

// --- tiny in-memory rate limiter (per IP, fixed window) ----------------------
function rateLimiter({ windowMs, max, name }) {
  const hits = new Map();

  return (req, res, next) => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const entry = hits.get(key);

    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    entry.count += 1;
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({ error: `Too many requests (${name}). Try again shortly.` });
    }
    return next();
  };
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);

  // Baseline security headers. A strict CSP is still on the roadmap because the
  // pages carry small inline scripts (see docs/recommendations.md #18).
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'same-origin',
      'Cross-Origin-Opener-Policy': 'same-origin'
    });
    next();
  });

  // The raw body is kept for webhook signature verification (Paystack signs the
  // exact bytes it sent, so re-serializing the parsed object would not match).
  app.use(
    express.json({
      limit: '64kb',
      verify: (req, _res, buffer) => {
        req.rawBody = Buffer.from(buffer);
      }
    })
  );

  // --- static files (allowlist) ---------------------------------------------
  // On a Node host this serves public/ directly; on Vercel the CDN serves the
  // same directory and this middleware is only reachable for API misses.
  const staticMiddleware = express.static(PUBLIC_DIR, { index: false, dotfiles: 'deny' });

  app.get('/', (_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api/') || req.path === '/health') return next();

    const name = path.basename(decodeURIComponent(req.path));
    if (!PUBLIC_FILES.has(name)) return res.status(404).type('text/plain').send('Not found');

    return staticMiddleware(req, res, next);
  });

  // --- health ---------------------------------------------------------------
  app.get('/health', (_req, res) => {
    // Version comes from package.json so /health cannot drift from the release.
    res.json({ status: 'ok', version: pkg.version, storage: db.backend() });
  });

  // --- catalogue (public, read-only) ---------------------------------------
  app.get('/api/products', async (_req, res, next) => {
    try {
      const data = await db.read();
    const products = (data.products || []).map(product => ({
      id: String(product.id),
      sku: product.sku,
      name: product.name,
      category: product.category,
      price: product.price,
      rating: product.rating,
      stock: product.stock,
      image: product.image,
      description: product.description
    }));
      res.json(products);
    } catch (error) {
      next(error);
    }
  });

  // --- create order ---------------------------------------------------------
  const orderLimiter = rateLimiter({ windowMs: 60_000, max: 30, name: 'orders' });

  app.post('/api/orders', orderLimiter, async (req, res, next) => {
    try {
      const order = await db.transaction(data => createOrderIn(data, req.body || {}));
      res.status(201).json({
        order: publicOrder(order),
        // Returned once at creation. The client stores it to read the order later.
        accessToken: order.accessToken
      });
    } catch (error) {
      next(error);
    }
  });

  // --- read one order (requires its token) ---------------------------------
  app.get('/api/orders/:id', async (req, res, next) => {
    try {
      const data = await db.read();
      const order = (data.orders || []).find(o => String(o.id) === String(req.params.id));
      const token = String(req.query.token || '');

      // Same 404 for "no such order" and "wrong token" so ids stay unprobeable.
      if (!order || !tokenMatches(order, token)) {
        return res.status(404).json({ error: 'Order not found' });
      }
      return res.json({ order: publicOrder(order) });
    } catch (error) {
      return next(error);
    }
  });

  // --- verify a Paystack payment -------------------------------------------
  const verifyLimiter = rateLimiter({ windowMs: 60_000, max: 30, name: 'verify' });

  app.post('/api/payments/verify', verifyLimiter, async (req, res, next) => {
    try {
      const { orderId, reference, token } = req.body || {};

      const data = await db.read();
      const order = (data.orders || []).find(o => String(o.id) === String(orderId));
      if (!order || !tokenMatches(order, token)) {
        return res.status(404).json({ error: 'Order not found' });
      }
      if (order.paymentMethod !== 'Paystack') {
        return res.status(400).json({ error: 'This order is not a card payment' });
      }
      if (order.paymentStatus === 'paid') {
        return res.json({ order: publicOrder(order), verified: true, alreadyPaid: true });
      }

      const expectedKobo = Math.round(Number(order.total) * 100);
      const result = await verifyPaystackPayment(reference || order.paymentReference, expectedKobo);

      if (!result.ok) {
        const status = result.code === 'NOT_CONFIGURED' ? 503 : result.code === 'UPSTREAM_ERROR' ? 502 : 402;
        return res.status(status).json({
          error:
            result.code === 'NOT_CONFIGURED'
              ? 'Card verification is not configured on this server (PAYSTACK_SECRET_KEY missing). The order stays pending.'
              : 'Payment could not be verified',
          code: result.code,
          detail: result.reason,
          order: publicOrder(order)
        });
      }

      const settlement = await db.transaction(dbData =>
        settlePaymentIn(dbData, {
          reference: reference || order.orderCode,
          amountKobo: result.amount,
          currency: result.currency
        })
      );

      if (settlement.code === 'AMOUNT_MISMATCH' || settlement.code === 'CURRENCY_MISMATCH') {
        return res.status(409).json({
          error: 'Verified amount does not match the order total',
          code: settlement.code,
          order: publicOrder(settlement.order)
        });
      }
      if (settlement.code === 'UNKNOWN_ORDER' || settlement.code === 'BAD_REFERENCE') {
        return res.status(404).json({ error: 'Order not found', code: settlement.code });
      }

      return res.json({
        order: publicOrder(settlement.order),
        verified: true,
        alreadyPaid: settlement.code === 'ALREADY_PAID'
      });
    } catch (error) {
      return next(error);
    }
  });

  // --- Paystack webhook -----------------------------------------------------
  // Settles orders whose customer paid but never returned to the tab. Paystack
  // retries failed deliveries, so this endpoint must be idempotent and fast; it is
  // deliberately not rate-limited.
  app.post('/api/payments/paystack/webhook', async (req, res, next) => {
    try {
      const secretKey = process.env.PAYSTACK_SECRET_KEY;
      if (!secretKey) {
        return res.status(503).json({ error: 'Webhook verification is not configured' });
      }

      const signature = req.get('x-paystack-signature') || '';
      if (!verifyWebhookSignature(req.rawBody, signature, secretKey)) {
        return res.status(401).json({ error: 'Invalid signature' });
      }

      const event = req.body || {};
      if (event.event !== 'charge.success') {
        // Acknowledge everything else so Paystack stops retrying.
        return res.json({ received: true, ignored: event.event || 'unknown' });
      }

      const data = event.data || {};
      const settlement = await db.transaction(dbData =>
        settlePaymentIn(dbData, {
          reference: data.reference,
          amountKobo: data.amount,
          currency: data.currency
        })
      );

      // Always 200 once the event is authentic: a mismatch is a human problem,
      // not a delivery problem, and retries cannot fix it.
      return res.json({
        received: true,
        result: settlement.code,
        orderId: settlement.order ? settlement.order.id : null
      });
    } catch (error) {
      return next(error);
    }
  });

  // --- optional reconciliation helper --------------------------------------
  app.post('/reconcile-preview', (req, res) => {
    const { orders = [], csvTransactions = [], tolerance = 100 } = req.body || {};

    if (!Array.isArray(orders) || !Array.isArray(csvTransactions)) {
      return res.status(400).json({ error: 'orders and csvTransactions must be arrays' });
    }
    if (orders.length > 5000 || csvTransactions.length > 5000) {
      return res.status(413).json({ error: 'Too many rows — 5000 max per array' });
    }

    const results = reconcileOrders(orders, csvTransactions, Number(tolerance) || 100);
    return res.json({ count: results.length, results });
  });

  // --- 404 + error handling -------------------------------------------------
  app.use((req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
    return res.status(404).type('text/plain').send('Not found');
  });

  // eslint-disable-next-line no-unused-vars
  app.use((error, _req, res, _next) => {
    if (error instanceof ApiError) {
      return res.status(error.status).json({ error: error.message, details: error.details });
    }
    if (error && error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body too large' });
    }
    if (error && error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON body' });
    }
    console.error('Unhandled API error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

module.exports = { createApp, PUBLIC_FILES, PAYMENT_METHODS };
