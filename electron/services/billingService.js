const { getDatabase } = require("../db/database");
const { normalizeText } = require("../utils/validators");

function listBills(payload = {}) {
  const db = getDatabase();

  const searchTerm = normalizeText(payload.searchTerm).toLowerCase();
  const statusFilter = normalizeText(payload.statusFilter);
  const customerId = Number(payload.customerId);

  let query = `
    SELECT
      b.id,
      b.customer_id,
      c.customer_code,
      c.full_name,
      c.meter_number,
      b.bill_date,
      b.previous_reading,
      b.current_reading,
      b.units_consumed,
      b.rate_used,
      b.total_amount,
      b.amount_paid,
      b.remaining_balance,
      b.payment_status
    FROM bills b
    INNER JOIN customers c ON c.id = b.customer_id
    WHERE 1 = 1
  `;

  const parameters = [];

  if (Number.isInteger(customerId) && customerId > 0) {
    query += " AND b.customer_id = ?";
    parameters.push(customerId);
  }

  if (statusFilter && statusFilter.toLowerCase() !== "all") {
    if (statusFilter.toLowerCase() === "open") {
      query += " AND b.payment_status IN ('Unpaid', 'Partially Paid')";
    } else {
      query += " AND b.payment_status = ?";
      parameters.push(statusFilter);
    }
  }

  query += " ORDER BY b.bill_date DESC, b.id DESC";

  let rows = db.prepare(query).all(...parameters);

  if (searchTerm) {
    rows = rows.filter((row) => {
      const searchable = [
        row.customer_code,
        row.full_name,
        row.meter_number,
        row.payment_status,
        row.bill_date
      ]
        .join(" ")
        .toLowerCase();

      return searchable.includes(searchTerm);
    });
  }

  return rows;
}

module.exports = {
  listBills
};
