const dayjs = require("dayjs");

const { getDatabase } = require("../db/database");

function getDailyCollections(payload = {}) {
  const db = getDatabase();
  const reportDate = payload.date || dayjs().format("YYYY-MM-DD");

  const payments = db
    .prepare(
      `SELECT
         p.id,
         p.payment_date,
         p.amount,
         p.note,
         c.customer_code,
         c.full_name
       FROM payments p
       INNER JOIN customers c ON c.id = p.customer_id
       WHERE p.payment_date = ?
       ORDER BY p.id DESC`
    )
    .all(reportDate);

  const totalCollected = payments.reduce((sum, payment) => sum + Number(payment.amount), 0);

  return {
    date: reportDate,
    totalCollected,
    payments
  };
}

function getMonthlyCollections(payload = {}) {
  const db = getDatabase();
  const reportMonth = payload.month || dayjs().format("YYYY-MM");

  const payments = db
    .prepare(
      `SELECT
         p.id,
         p.payment_date,
         p.amount,
         c.customer_code,
         c.full_name
       FROM payments p
       INNER JOIN customers c ON c.id = p.customer_id
       WHERE substr(p.payment_date, 1, 7) = ?
       ORDER BY p.payment_date ASC, p.id ASC`
    )
    .all(reportMonth);

  const dailyMap = new Map();
  let totalCollected = 0;

  for (const payment of payments) {
    totalCollected += Number(payment.amount);
    const day = payment.payment_date;
    const runningTotal = dailyMap.get(day) || 0;
    dailyMap.set(day, runningTotal + Number(payment.amount));
  }

  const dailyBreakdown = Array.from(dailyMap.entries()).map(([date, amount]) => ({
    date,
    amount
  }));

  return {
    month: reportMonth,
    totalCollected,
    paymentCount: payments.length,
    dailyBreakdown,
    payments
  };
}

function getPendingPaymentsReport() {
  const db = getDatabase();

  const pendingBills = db
    .prepare(
      `SELECT
         b.id,
         b.bill_date,
         b.total_amount,
         b.amount_paid,
         b.remaining_balance,
         b.payment_status,
         c.customer_code,
         c.full_name,
         c.meter_number,
         c.phone
       FROM bills b
       INNER JOIN customers c ON c.id = b.customer_id
       WHERE b.remaining_balance > 0
       ORDER BY b.bill_date DESC, b.id DESC`
    )
    .all();

  const totalPendingAmount = pendingBills.reduce(
    (sum, bill) => sum + Number(bill.remaining_balance),
    0
  );

  return {
    totalPendingAmount,
    pendingCount: pendingBills.length,
    pendingBills
  };
}

module.exports = {
  getDailyCollections,
  getMonthlyCollections,
  getPendingPaymentsReport
};
