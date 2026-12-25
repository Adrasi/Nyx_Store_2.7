// Regression guards for the bugs that are cheap to reintroduce:
// interpolated inline handlers (stored XSS) and a hardcoded production API host.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
// Browser assets live in public/; server modules live in lib/.
const pub = file => read(path.join('public', file));

const clientScripts = ['script.js', 'checkout.js', 'success.js', 'orders.js', 'storage.js', 'whatsapp-checkout.js'];

test('no client script interpolates data into an inline event handler', () => {
  // The bug this guards: onclick="fn('${escapeHtml(id)}')" — the browser decodes
  // &#39; back to a quote before parsing the JS, breaking out of the string.
  const inlineHandler = /\son[a-z]+\s*=\s*(?:"[^"]*\$\{|\x27[^\x27]*\$\{)/i;

  for (const file of clientScripts) {
    const source = pub(file);
    assert.ok(
      !inlineHandler.test(source),
      `${file} interpolates data into an inline handler; use data-* attributes + delegation instead`
    );
  }
});

test('cart row actions are data-driven and handled by the delegated listener', () => {
  const source = pub('script.js');

  const actions = new Set(
    [...source.matchAll(/data-action="([a-z]+)"/g)].map(match => match[1])
  );
  assert.ok(actions.size > 0, 'expected data-action triggers in script.js');

  for (const action of actions) {
    assert.ok(
      new RegExp(`action === '${action}'`).test(source),
      `data-action="${action}" has no branch in the delegated click listener`
    );
  }

  assert.match(source, /addEventListener\('click'/, 'delegated click listener is missing');
  assert.match(source, /event\.target\.closest\('\[data-action\]'\)/, 'listener must resolve the trigger with closest()');
});

test('the browser never posts prices or payment status to the order API', () => {
  const source = pub('checkout.js');

  // Scope to the request payload itself: display-only maths elsewhere is fine.
  const start = source.indexOf('async function createOrder');
  const end = source.indexOf('async function verifyCardPayment');
  assert.ok(start > -1 && end > start, 'createOrder() not found');
  const payload = source.slice(start, end);

  for (const forbidden of ['paymentStatus', 'subtotal', 'total:', 'price:', 'deliveryFee']) {
    assert.ok(
      !payload.includes(forbidden),
      `createOrder() must not send "${forbidden}" — the server prices the order`
    );
  }

  assert.match(
    payload,
    /items:\s*cart\.map\(x => \(\{ productId: x\.productId, quantity: x\.quantity \}\)\)/,
    'only productId + quantity should be sent per line'
  );
});

test('the storefront API base URL is relative (same-origin) by default', () => {
  const source = pub('config.js');

  // localhost is allowed: it is the file:// fallback for opening HTML from disk.
  assert.ok(
    !/return\s+'https?:\/\/(?!localhost)[^']+'/.test(source),
    'config.js must not hardcode a non-local API host; it should default to same-origin'
  );
  assert.ok(!/onrender\.com/.test(source), 'config.js must not point at a demo deployment');
  assert.match(source, /NYX_API_URL/, 'window.NYX_API_URL override should stay supported');
  assert.match(source, /URLSearchParams[\s\S]{0,80}get\('api'\)/, '?api= override should stay supported');
});

test('static hosting is an allowlist that excludes server and data files', () => {
  const source = read('lib/app.js');
  const block = source.match(/const PUBLIC_FILES = new Set\(\[([\s\S]*?)\]\);/);
  assert.ok(block, 'PUBLIC_FILES allowlist not found in lib/app.js');

  const allowed = [...block[1].matchAll(/'([^']+)'/g)].map(match => match[1]);
  assert.ok(allowed.includes('index.html'), 'index.html must be servable');

  for (const forbidden of [
    'db.json',
    'db.seed.json',
    'data.json',
    'package.json',
    'bin/server.js',
    '.env',
    'lib/orders.js',
    'README.md'
  ]) {
    assert.ok(!allowed.includes(forbidden), `${forbidden} must not be in the static allowlist`);
  }
});

test('committed seed data stays separate from the working database', () => {
  assert.ok(fs.existsSync(path.join(root, 'db.seed.json')), 'db.seed.json should be committed');

  const gitignore = read('.gitignore');
  assert.match(gitignore, /^db\.json$/m, 'db.json should be gitignored');
});
