const dayjs = require("dayjs");

const { getDatabase } = require("../db/database");

function getDashboardStats() {
  const db = getDatabase();

  const totalCustomers = db.prepare("SELECT COUNT(*) AS count FROM customers").get().count;

  const totalCollected = Number(
    db.prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM payments").get().total
  );

  const totalOutstanding = Number(
    db.prepare("SELECT COALESCE(SUM(remaining_balance), 0) AS total FROM bills").get().total
  );

  const paidCustomers = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM (
         SELECT c.id
         FROM customers c
         LEFT JOIN bills b ON b.customer_id = c.id
         GROUP BY c.id
         HAVING COALESCE(SUM(b.remaining_balance), 0) = 0
       ) t`
    )
    .get().count;

  const pendingCustomers = Number(totalCustomers) - Number(paidCustomers);

  const today = dayjs().format("YYYY-MM-DD");
  const todayCollection = Number(
    db
      .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE payment_date = ?")
      .get(today).total
  );

  const recentPayments = db
    .prepare(
      `SELECT
         p.id,
         p.payment_date,
         p.amount,
         c.customer_code,
         c.full_name
       FROM payments p
       INNER JOIN customers c ON c.id = p.customer_id
       ORDER BY p.payment_date DESC, p.id DESC
       LIMIT 8`
    )
    .all();

  return {
    totalCustomers: Number(totalCustomers),
    totalCollected,
    totalOutstanding,
    paidCustomers,
    pendingCustomers,
    todayCollection,
    recentPayments
  };
}

module.exports = {
  getDashboardStats
};
