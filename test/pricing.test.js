const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../public/pricing');

const headphones = { price: 85000, quantity: 1 };
const backpack = { price: 32000, quantity: 1 };

test('empty cart has no delivery charge and a zero total', () => {
  const totals = pricing.computeTotals([], null);

  assert.equal(totals.subtotal, 0);
  assert.equal(totals.deliveryFee, 0);
  assert.equal(totals.total, 0);
});

test('flat delivery fee applies below the free threshold', () => {
  const totals = pricing.computeTotals([backpack], null);

  assert.equal(totals.subtotal, 32000);
  assert.equal(totals.deliveryFee, 2500);
  assert.equal(totals.total, 34500);
  assert.equal(totals.freeDelivery, false);
});

test('delivery is free once the subtotal clears the threshold', () => {
  const totals = pricing.computeTotals([headphones, backpack], null);

  assert.equal(totals.subtotal, 117000);
  assert.equal(totals.deliveryFee, 0);
  assert.equal(totals.freeDelivery, true);
  assert.equal(totals.total, 117000);
});

test('threshold is inclusive and configurable', () => {
  assert.equal(pricing.deliveryFee(100000), 0);
  assert.equal(pricing.deliveryFee(99999), 2500);

  globalThis.STORE_CONFIG = { delivery: { flatFee: 1500, freeThreshold: 50000 } };
  try {
    assert.equal(pricing.deliveryFee(50000), 0);
    assert.equal(pricing.deliveryFee(49999), 1500);
  } finally {
    delete globalThis.STORE_CONFIG;
  }
});

test('promo discount is applied after the subtotal and before delivery', () => {
  const totals = pricing.computeTotals([headphones, backpack], 'NYX10');

  assert.equal(totals.discount, 11700);
  assert.equal(totals.deliveryFee, 0);
  assert.equal(totals.total, 105300);
  assert.equal(totals.promoCode, 'NYX10');
});

test('promo codes are case-insensitive and unknown codes are ignored', () => {
  assert.equal(pricing.computeTotals([backpack], 'welcome15').discount, 4800);
  assert.equal(pricing.computeTotals([backpack], 'nope').discount, 0);
  assert.equal(pricing.computeTotals([backpack], 'nope').promoCode, null);
});

test('quantity is respected and never drops below one', () => {
  assert.equal(pricing.subtotal([{ price: 1000, quantity: 3 }]), 3000);
  assert.equal(pricing.subtotal([{ price: 1000, quantity: 0 }]), 1000);
  assert.equal(pricing.subtotal([{ price: 1000 }]), 1000);
});

test('totals can never go negative', () => {
  const totals = pricing.computeTotals([{ price: 100, quantity: 1 }], 'NYX10');
  assert.ok(totals.total >= 0);
});

test('money() formats in the configured currency', () => {
  assert.match(pricing.money(34500), /34,500/);
  assert.match(pricing.money(null), /0/);
});
