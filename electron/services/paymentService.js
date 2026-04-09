const dayjs = require("dayjs");

const { getDatabase } = require("../db/database");
const { assertPositiveNumber, assertDateLike, normalizeText, roundCurrency } = require("../utils/validators");

function listPayments(payload = {}) {
  const db = getDatabase();

  const customerId = Number(payload.customerId);
  const billId = Number(payload.billId);
  const searchTerm = normalizeText(payload.searchTerm).toLowerCase();

  let query = `
    SELECT
      p.id,
      p.bill_id,
      p.customer_id,
      c.customer_code,
      c.full_name,
      b.bill_date,
      p.payment_date,
      p.amount,
      p.note
    FROM payments p
    INNER JOIN customers c ON c.id = p.customer_id
    INNER JOIN bills b ON b.id = p.bill_id
    WHERE 1 = 1
  `;

  const params = [];

  if (Number.isInteger(customerId) && customerId > 0) {
    query += " AND p.customer_id = ?";
    params.push(customerId);
  }

  if (Number.isInteger(billId) && billId > 0) {
    query += " AND p.bill_id = ?";
    params.push(billId);
  }

  query += " ORDER BY p.payment_date DESC, p.id DESC";

  let rows = db.prepare(query).all(...params);

  if (searchTerm) {
    rows = rows.filter((row) => {
      const searchable = [
        row.customer_code,
        row.full_name,
        row.bill_date,
        row.payment_date,
        row.amount,
        row.note
      ]
        .join(" ")
        .toLowerCase();

      return searchable.includes(searchTerm);
    });
  }

  return rows;
}

function createPayment(payload = {}) {
  const db = getDatabase();

  const billId = Number(payload.billId);
  const amount = assertPositiveNumber(payload.amount, "Payment amount", { allowZero: false });
  const paymentDate = payload.paymentDate
    ? assertDateLike(payload.paymentDate, "Payment date")
    : dayjs().format("YYYY-MM-DD");
  const note = normalizeText(payload.note);

  if (!Number.isInteger(billId) || billId <= 0) {
    throw new Error("Invalid bill ID.");
  }

  const transaction = db.transaction(() => {
    const bill = db
      .prepare(
        `SELECT id, customer_id, total_amount, amount_paid, remaining_balance, payment_status
         FROM bills
         WHERE id = ?`
      )
      .get(billId);

    if (!bill) {
      throw new Error("Bill was not found.");
    }

    if (bill.payment_status === "Paid" || Number(bill.remaining_balance) <= 0) {
      throw new Error("This bill is already fully paid.");
    }

    if (amount > Number(bill.remaining_balance)) {
      throw new Error("Payment amount cannot exceed remaining balance.");
    }

    db.prepare(
      `INSERT INTO payments (bill_id, customer_id, payment_date, amount, note)
       VALUES (?, ?, ?, ?, ?)`
    ).run(billId, bill.customer_id, paymentDate, amount, note || null);

    const updatedPaidAmount = roundCurrency(Number(bill.amount_paid) + amount);
    const updatedRemaining = roundCurrency(Number(bill.total_amount) - updatedPaidAmount);
    const updatedStatus = updatedRemaining <= 0 ? "Paid" : "Partially Paid";

    db.prepare(
      `UPDATE bills
       SET amount_paid = ?, remaining_balance = ?, payment_status = ?
       WHERE id = ?`
    ).run(updatedPaidAmount, updatedRemaining, updatedStatus, billId);

    return {
      billId,
      customerId: bill.customer_id,
      amountPaid: amount,
      updatedPaidAmount,
      remainingBalance: updatedRemaining,
      paymentStatus: updatedStatus
    };
  });

  return transaction();
}

module.exports = {
  listPayments,
  createPayment
};
