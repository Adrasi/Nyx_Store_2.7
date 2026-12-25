const test = require('node:test');
const assert = require('node:assert/strict');

const { normalizePhone, reconcileOrders } = require('../api/reconcile-csv');

const order = (overrides = {}) => ({
  Order_ID: 'WA-20260907-1001',
  Order_Total: 34500,
  Payment_Ref: '',
  Phone_Number: '08031234567',
  ...overrides
});

const tx = (overrides = {}) => ({
  reference: 'TXN-AAA',
  gross_amount: 34500,
  fee: 250,
  customer_phone: '08031234567',
  narration: 'Transfer',
  ...overrides
});

test('normalizePhone keeps the last 10 digits', () => {
  assert.equal(normalizePhone('+234 803 123 4567'), '8031234567');
  assert.equal(normalizePhone('08031234567'), '8031234567');
  assert.equal(normalizePhone(''), '');
  assert.equal(normalizePhone('12345'), '12345');
});

test('matches on exact payment reference', () => {
  const results = reconcileOrders(
    [order({ Payment_Ref: 'TXN-AAA' })],
    [tx({ reference: 'TXN-AAA', narration: 'nothing useful here' })]
  );

  assert.equal(results.length, 1);
  assert.equal(results[0].Match_Status, 'MATCHED');
  assert.equal(results[0].CSV_Reference, 'TXN-AAA');
  assert.match(results[0].Notes, /EXACT_REF/);
  assert.equal(results[0].Net_Settled, 34250);
});

test('matches on order id in narration when no reference is stored', () => {
  const results = reconcileOrders(
    [order()],
    [tx({ reference: 'TXN-BBB', narration: 'TRF/WA-20260907-1001/JOHN' })]
  );

  assert.equal(results[0].Match_Status, 'MATCHED');
  assert.match(results[0].Notes, /ORDER_ID_NARRATION/);
});

test('falls back to phone + amount within tolerance and flags it PROBABLE', () => {
  const results = reconcileOrders(
    [order({ Phone_Number: '08031234567' })],
    [tx({ reference: 'TXN-CCC', gross_amount: 34500, customer_phone: '2348031234567' })],
    100
  );

  assert.equal(results[0].Match_Status, 'PROBABLE');
  assert.match(results[0].Notes, /PROBABLE_PHONE_AMOUNT/);
});

test('phone match outside tolerance is not accepted', () => {
  const results = reconcileOrders(
    [order()],
    [tx({ reference: 'TXN-DDD', gross_amount: 30000 })]
  );

  assert.equal(results[0].Match_Status, 'UNPAID');
});

test('short payment matched by reference is UNDERPAID with a negative variance', () => {
  const results = reconcileOrders(
    [order({ Payment_Ref: 'TXN-EEE' })],
    [tx({ reference: 'TXN-EEE', gross_amount: 30000 })]
  );

  assert.equal(results[0].Match_Status, 'UNDERPAID');
  assert.equal(results[0].Variance, -4500);
});

test('partial transfer with no reference stays UNPAID but is flagged for review', () => {
  const results = reconcileOrders(
    [order()],
    [tx({ reference: 'TXN-PARTIAL', gross_amount: 30000, customer_phone: '08031234567' })]
  );

  const [row] = results;
  assert.equal(row.Match_Status, 'UNPAID');
  assert.equal(row.CSV_Reference, 'TXN-PARTIAL');
  assert.equal(row.CSV_Gross_Paid, 30000);
  assert.match(row.Notes, /partial transfer/i);

  // The credit is still reported as unclaimed so finance can eyeball it.
  assert.ok(results.some(r => r.Match_Status === 'UNMATCHED_CREDIT'));
});

test('order with no settlement is UNPAID', () => {
  const results = reconcileOrders([order()], []);

  assert.equal(results[0].Match_Status, 'UNPAID');
  assert.equal(results[0].CSV_Gross_Paid, 0);
  assert.equal(results[0].Variance, -34500);
});

test('unclaimed credits surface as UNMATCHED_CREDIT', () => {
  const results = reconcileOrders(
    [order({ Payment_Ref: 'TXN-AAA' })],
    [tx({ reference: 'TXN-AAA' }), tx({ reference: 'TXN-ORPHAN', gross_amount: 5000 })]
  );

  const orphan = results.find(r => r.CSV_Reference === 'TXN-ORPHAN');
  assert.ok(orphan, 'orphan credit should be reported');
  assert.equal(orphan.Order_ID, 'UNLINKED');
  assert.equal(orphan.Match_Status, 'UNMATCHED_CREDIT');
});

test('a single transaction is never matched to two orders', () => {
  const results = reconcileOrders(
    [
      order({ Order_ID: 'WA-1', Payment_Ref: 'TXN-SAME' }),
      order({ Order_ID: 'WA-2', Payment_Ref: 'TXN-SAME' })
    ],
    [tx({ reference: 'TXN-SAME' })]
  );

  const matched = results.filter(r => r.Match_Status === 'MATCHED');
  assert.equal(matched.length, 1, 'only the first order may claim the reference');
  assert.equal(results.filter(r => r.Match_Status === 'UNPAID').length, 1);
});
