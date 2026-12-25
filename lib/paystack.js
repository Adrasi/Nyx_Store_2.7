// Paystack server-side verification.
//
// The browser's success callback is a hint, not proof: it says "the popup closed
// successfully", and anyone can replay or forge it. The only trustworthy signal
// is asking Paystack directly with the secret key, then checking that the amount
// and currency match the order we stored.
const crypto = require('crypto');

const VERIFY_URL = 'https://api.paystack.co/transaction/verify/';

/**
 * @returns {Promise<{ok: boolean, code: string, status?: number, amount?: number, currency?: string, reason?: string}>}
 */
async function verifyPaystackPayment(reference, expectedAmountKobo, options = {}) {
  const secretKey = options.secretKey ?? process.env.PAYSTACK_SECRET_KEY;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 10000;

  if (!secretKey) {
    return { ok: false, code: 'NOT_CONFIGURED', reason: 'PAYSTACK_SECRET_KEY is not set' };
  }
  if (!reference) {
    return { ok: false, code: 'BAD_REQUEST', reason: 'Missing payment reference' };
  }

  let response;
  try {
    response = await fetchImpl(VERIFY_URL + encodeURIComponent(reference), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        Accept: 'application/json'
      },
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
        ? AbortSignal.timeout(timeoutMs)
        : undefined
    });
  } catch (error) {
    return { ok: false, code: 'UPSTREAM_ERROR', reason: String(error && error.message) };
  }

  if (!response.ok) {
    return { ok: false, code: 'UPSTREAM_ERROR', reason: `Paystack responded ${response.status}` };
  }

  let body;
  try {
    body = await response.json();
  } catch {
    return { ok: false, code: 'UPSTREAM_ERROR', reason: 'Unreadable Paystack response' };
  }

  const data = (body && body.data) || {};
  if (!body || body.status !== true || data.status !== 'success') {
    return { ok: false, code: 'NOT_PAID', reason: data.gateway_response || 'Payment not successful' };
  }

  const paid = Number(data.amount);
  const expected = Number(expectedAmountKobo);
  if (Number.isFinite(expected) && paid !== expected) {
    return {
      ok: false,
      code: 'AMOUNT_MISMATCH',
      amount: paid,
      currency: data.currency,
      reason: `Expected ${expected} kobo, gateway reported ${paid} kobo`
    };
  }

  if (data.currency && data.currency !== 'NGN') {
    return { ok: false, code: 'CURRENCY_MISMATCH', currency: data.currency };
  }

  return { ok: true, code: 'VERIFIED', amount: paid, currency: data.currency, status: data.status };
}

/**
 * Verifies the `x-paystack-signature` header: HMAC-SHA512 of the *raw* request
 * body, keyed with the secret key. Comparison is timing-safe.
 */
function verifyWebhookSignature(rawBody, signature, secretKey) {
  if (!Buffer.isBuffer(rawBody) || !rawBody.length) return false;
  if (typeof signature !== 'string' || !/^[a-f0-9]{128}$/i.test(signature)) return false;

  const key = secretKey ?? process.env.PAYSTACK_SECRET_KEY;
  if (!key) return false;

  const expected = crypto.createHmac('sha512', key).update(rawBody).digest('hex');
  const given = signature.toLowerCase();
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(given, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

module.exports = { verifyPaystackPayment, verifyWebhookSignature };
