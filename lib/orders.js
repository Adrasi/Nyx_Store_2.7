// Server-authoritative order creation.
//
// The browser sends only *what* the customer wants — never what it costs. Prices,
// discounts, delivery and totals are recomputed here from the catalogue using the
// same pricing module the front end uses, and stock is checked and decremented in
// the same serialized transaction that writes the order.
const crypto = require('crypto');

// config.js and pricing.js live in public/ because the browser loads them; the
// server requires the same files so displayed and charged totals cannot drift.
const { STORE_CONFIG } = require('../public/config.js');
const pricing = require('../public/pricing.js');

const PAYMENT_METHODS = ['Paystack', 'WhatsApp Checkout', 'Pay on Delivery'];
const METHOD_PREFIX = {
  Paystack: 'CARD',
  'WhatsApp Checkout': 'WA',
  'Pay on Delivery': 'POD'
};

class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const str = value => (typeof value === 'string' ? value.trim() : '');

function validateCustomer(raw) {
  const customer = raw && typeof raw === 'object' ? raw : {};
  const clean = {
    name: str(customer.name),
    email: str(customer.email).toLowerCase(),
    phone: str(customer.phone),
    address: str(customer.address),
    city: str(customer.city)
  };

  const missing = ['name', 'email', 'phone', 'address', 'city'].filter(key => !clean[key]);
  if (missing.length) {
    throw new ApiError(400, 'Missing delivery details', { fields: missing });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) {
    throw new ApiError(400, 'Invalid email address', { fields: ['email'] });
  }
  if (clean.phone.replace(/\D/g, '').length < 7) {
    throw new ApiError(400, 'Invalid phone number', { fields: ['phone'] });
  }
  return clean;
}

function validateItems(raw, products) {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new ApiError(400, 'Your cart is empty');
  }
  if (raw.length > STORE_CONFIG.orders.maxItems) {
    throw new ApiError(400, `Too many line items (max ${STORE_CONFIG.orders.maxItems})`);
  }

  const seen = new Set();
  return raw.map(entry => {
    const productId = str(String((entry && entry.productId) ?? ''));
    const quantity = Number((entry && entry.quantity) ?? 1);

    if (!productId) throw new ApiError(400, 'Each item needs a productId');
    if (seen.has(productId)) throw new ApiError(400, 'Duplicate product in cart', { productId });
    seen.add(productId);

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > STORE_CONFIG.orders.maxQuantity) {
      throw new ApiError(400, `Invalid quantity for product ${productId}`, { productId });
    }

    const product = products.find(p => String(p.id) === productId);
    if (!product) throw new ApiError(400, `Unknown product: ${productId}`, { productId });

    // Prices come from the catalogue, never from the request body.
    return {
      productId: String(product.id),
      sku: product.sku || `SKU-${100 + Number(product.id || 0)}`,
      name: product.name,
      price: Number(product.price) || 0,
      quantity,
      total: (Number(product.price) || 0) * quantity
    };
  });
}

function validatePaymentMethod(raw) {
  const method = str(raw) || 'Paystack';
  if (!PAYMENT_METHODS.includes(method)) {
    throw new ApiError(400, 'Unsupported payment method', { allowed: PAYMENT_METHODS });
  }
  return method;
}

function makeOrderCode(method, existing) {
  const prefix = METHOD_PREFIX[method] || STORE_CONFIG.whatsapp.orderPrefix || 'WA';
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const suffix = String(crypto.randomInt(1000, 10000));
    const code = `${prefix}-${stamp}-${suffix}`;
    if (!existing.some(order => order.orderCode === code)) return code;
  }
  return `${prefix}-${stamp}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function newAccessToken() {
  return crypto.randomBytes(24).toString('hex');
}

// Customer-facing shape: never leaks the access token or internal fields.
function publicOrder(order) {
  return {
    id: order.id,
    orderCode: order.orderCode,
    customer: order.customer,
    items: order.items,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    discount: order.discount,
    total: order.total,
    promoCode: order.promoCode,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    paymentReference: order.paymentReference || null,
    status: order.status,
    createdAt: order.createdAt
  };
}

function tokenMatches(order, token) {
  if (!order || typeof token !== 'string' || !token) return false;
  const expected = Buffer.from(String(order.accessToken || ''), 'utf8');
  const given = Buffer.from(token, 'utf8');
  if (!expected.length || expected.length !== given.length) return false;
  return crypto.timingSafeEqual(expected, given);
}

// The one place an order becomes paid. Used by POST /api/payments/verify (customer
// returns to the tab) and by the Paystack webhook (customer paid and closed it).
// Idempotent: replaying a settlement is a no-op, and the amount is always checked
// against the stored order rather than anything the caller sent.
function settlePaymentIn(data, { reference, amountKobo, currency }) {
  const ref = String(reference || '').trim();
  if (!ref) return { code: 'BAD_REFERENCE' };

  const order = (data.orders || []).find(
    o => String(o.orderCode) === ref || String(o.paymentReference || '') === ref
  );
  if (!order) return { code: 'UNKNOWN_ORDER', reference: ref };

  if (currency && String(currency).toUpperCase() !== 'NGN') {
    return { code: 'CURRENCY_MISMATCH', order };
  }

  const expectedKobo = Math.round(Number(order.total) * 100);
  const paidKobo = Number(amountKobo);
  if (!Number.isFinite(paidKobo) || paidKobo !== expectedKobo) {
    return { code: 'AMOUNT_MISMATCH', order, expectedKobo, paidKobo };
  }

  if (order.paymentStatus === 'paid') {
    return { code: 'ALREADY_PAID', order };
  }

  order.paymentStatus = 'paid';
  order.paymentReference = reference;
  order.status = 'Payment successful';
  return { code: 'SETTLED', order };
}

// Builds the order record from validated input. Pure: no I/O, so it is easy to test.
function buildOrder({ items, customer, paymentMethod, promoCode, products, existingOrders, now }) {
  const lines = validateItems(items, products);
  const totals = pricing.computeTotals(lines, promoCode, STORE_CONFIG);

  const stockProblems = lines
    .map(line => {
      const product = products.find(p => String(p.id) === line.productId);
      const available = Number(product.stock);
      if (!Number.isFinite(available)) return null;
      if (line.quantity > available) {
        return { productId: line.productId, name: product.name, requested: line.quantity, available };
      }
      return null;
    })
    .filter(Boolean);

  if (stockProblems.length) {
    throw new ApiError(409, 'Some items are no longer available in that quantity', {
      stock: stockProblems
    });
  }

  const createdAt = (now || new Date()).toISOString();
  const order = {
    id: `ord_${crypto.randomBytes(8).toString('hex')}`,
    orderCode: makeOrderCode(paymentMethod, existingOrders),
    accessToken: newAccessToken(),
    customer,
    items: lines,
    subtotal: totals.subtotal,
    deliveryFee: totals.deliveryFee,
    discount: totals.discount,
    total: totals.total,
    promoCode: totals.promoCode,
    paymentMethod,
    // Always pending at creation. Only /api/payments/verify (or a webhook, later)
    // may mark an order paid — the browser cannot.
    paymentStatus: 'pending',
    paymentReference: null,
    status: 'Order placed',
    createdAt
  };

  return order;
}

// Caller must run this inside db.transaction() so stock and order stay in sync.
function createOrderIn(data, payload) {
  const customer = validateCustomer(payload.customer);
  const paymentMethod = validatePaymentMethod(payload.paymentMethod);
  const items = payload.items;
  const promoCode = payload.promoCode ? String(payload.promoCode) : null;

  const order = buildOrder({
    items,
    customer,
    paymentMethod,
    promoCode,
    products: data.products || [],
    existingOrders: data.orders || []
  });

  // Decrement stock for the lines just validated.
  for (const line of order.items) {
    const product = data.products.find(p => String(p.id) === line.productId);
    if (Number.isFinite(Number(product.stock))) {
      product.stock = Math.max(0, Number(product.stock) - line.quantity);
    }
  }

  data.orders = data.orders || [];
  data.orders.push(order);
  return order;
}

module.exports = {
  ApiError,
  PAYMENT_METHODS,
  publicOrder,
  tokenMatches,
  validateCustomer,
  validateItems,
  validatePaymentMethod,
  buildOrder,
  createOrderIn,
  settlePaymentIn
};
