/**
 * CSV Reconciliation Engine (Node.js / CommonJS)
 * Matches WhatsApp_Orders records against payment gateway/bank CSV rows
 * using exact Payment_Ref, Order_ID in narration, or normalized phone + amount.
 */

function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function reconcileOrders(orders, csvTransactions, tolerance = 100) {
  const usedTxRefs = new Set();
  const results = [];

  for (const order of orders) {
    const expected = Number(order.Order_Total ?? order.total ?? 0);
    const orderId = String(order.Order_ID ?? order.orderCode ?? order.id ?? '').trim();
    const orderRef = String(order.Payment_Ref ?? order.reference ?? '').trim().toLowerCase();
    const orderPhone = normalizePhone(order.Phone_Number ?? order.customer?.phone);

    let match = csvTransactions.find(
      tx => !usedTxRefs.has(tx.reference) && orderRef && String(tx.reference).toLowerCase() === orderRef
    );
    let matchMethod = 'EXACT_REF';

    if (!match && orderId) {
      match = csvTransactions.find(
        tx =>
          !usedTxRefs.has(tx.reference) &&
          String(tx.narration || '').toUpperCase().includes(orderId.toUpperCase())
      );
      matchMethod = 'ORDER_ID_NARRATION';
    }

    if (!match && orderPhone) {
      match = csvTransactions.find(
        tx =>
          !usedTxRefs.has(tx.reference) &&
          normalizePhone(tx.customer_phone) === orderPhone &&
          Math.abs(Number(tx.gross_amount) - expected) <= tolerance
      );
      matchMethod = 'PROBABLE_PHONE_AMOUNT';
    }

    if (!match) {
      // Stay UNPAID (a phone + wrong amount is not proof of payment), but point
      // the human at the likely partial transfer instead of hiding it.
      const partial = orderPhone
        ? csvTransactions.find(
            tx =>
              !usedTxRefs.has(tx.reference) &&
              normalizePhone(tx.customer_phone) === orderPhone &&
              Number(tx.gross_amount || 0) < expected
          )
        : null;

      results.push({
        Order_ID: orderId,
        Sheet_Total: expected,
        CSV_Gross_Paid: partial ? Number(partial.gross_amount || 0) : 0,
        Gateway_Fee: partial ? Number(partial.fee || 0) : 0,
        Net_Settled: partial ? Number(partial.gross_amount || 0) - Number(partial.fee || 0) : 0,
        Variance: partial ? Number(partial.gross_amount || 0) - expected : -expected,
        Match_Status: 'UNPAID',
        CSV_Reference: partial ? partial.reference : '',
        Notes: partial
          ? `No confirmed match. Possible partial transfer ${partial.reference} from the same phone — review before chasing payment`
          : 'No matching settlement found in CSV'
      });
      continue;
    }

    usedTxRefs.add(match.reference);
    const gross = Number(match.gross_amount || 0);
    const fee = Number(match.fee || 0);
    const variance = gross - expected;

    let status = 'MATCHED';
    if (variance < -tolerance) status = 'UNDERPAID';
    else if (matchMethod === 'PROBABLE_PHONE_AMOUNT') status = 'PROBABLE';

    results.push({
      Order_ID: orderId,
      Sheet_Total: expected,
      CSV_Gross_Paid: gross,
      Gateway_Fee: fee,
      Net_Settled: gross - fee,
      Variance: variance,
      Match_Status: status,
      CSV_Reference: match.reference,
      Notes: `Matched via ${matchMethod}`
    });
  }

  for (const tx of csvTransactions) {
    if (!usedTxRefs.has(tx.reference)) {
      results.push({
        Order_ID: 'UNLINKED',
        Sheet_Total: 0,
        CSV_Gross_Paid: Number(tx.gross_amount || 0),
        Gateway_Fee: Number(tx.fee || 0),
        Net_Settled: Number(tx.gross_amount || 0) - Number(tx.fee || 0),
        Variance: Number(tx.gross_amount || 0),
        Match_Status: 'UNMATCHED_CREDIT',
        CSV_Reference: tx.reference,
        Notes: `Credit received with no WhatsApp order (${tx.narration || 'no narration'})`
      });
    }
  }

  return results;
}

module.exports = { normalizePhone, reconcileOrders };
