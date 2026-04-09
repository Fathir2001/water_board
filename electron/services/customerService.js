const { getDatabase } = require("../db/database");
const { assertRequired, normalizeText } = require("../utils/validators");

const SORTABLE_FIELDS = new Set([
  "customer_code",
  "full_name",
  "address",
  "phone",
  "meter_number",
  "outstanding_balance",
  "account_status",
  "created_at"
]);

function toCustomerCode(id) {
  return `CUST-${String(id).padStart(4, "0")}`;
}

function getCustomerById(customerId) {
  const db = getDatabase();
  return db
    .prepare(
      `SELECT id, customer_code, full_name, address, phone, meter_number, created_at, updated_at
       FROM customers
       WHERE id = ?`
    )
    .get(customerId);
}

function listCustomers(payload = {}) {
  const db = getDatabase();

  const searchTerm = normalizeText(payload.searchTerm).toLowerCase();
  const statusFilter = normalizeText(payload.statusFilter).toLowerCase();
  const sortBy = normalizeText(payload.sortBy) || "full_name";
  const sortDirection = normalizeText(payload.sortDirection).toLowerCase() === "desc" ? "desc" : "asc";

  const rows = db
    .prepare(
      `SELECT
         c.id,
         c.customer_code,
         c.full_name,
         c.address,
         c.phone,
         c.meter_number,
         c.created_at,
         c.updated_at,
         COALESCE(SUM(b.remaining_balance), 0) AS outstanding_balance,
         CASE
           WHEN COALESCE(SUM(b.remaining_balance), 0) > 0 THEN 'Pending'
           ELSE 'Paid'
         END AS account_status
       FROM customers c
       LEFT JOIN bills b ON b.customer_id = c.id
       GROUP BY c.id`
    )
    .all();

  let filteredRows = rows;

  if (searchTerm) {
    filteredRows = filteredRows.filter((row) => {
      const searchable = [
        row.customer_code,
        row.full_name,
        row.address,
        row.phone,
        row.meter_number
      ]
        .join(" ")
        .toLowerCase();

      return searchable.includes(searchTerm);
    });
  }

  if (statusFilter && statusFilter !== "all") {
    filteredRows = filteredRows.filter(
      (row) => row.account_status.toLowerCase() === statusFilter
    );
  }

  const normalizedSortBy = SORTABLE_FIELDS.has(sortBy) ? sortBy : "full_name";

  filteredRows.sort((leftRow, rightRow) => {
    const leftValue = leftRow[normalizedSortBy];
    const rightValue = rightRow[normalizedSortBy];

    if (typeof leftValue === "number" && typeof rightValue === "number") {
      return sortDirection === "asc" ? leftValue - rightValue : rightValue - leftValue;
    }

    const compared = String(leftValue).localeCompare(String(rightValue));
    return sortDirection === "asc" ? compared : -compared;
  });

  return filteredRows;
}

function createCustomer(payload = {}) {
  const db = getDatabase();

  const fullName = normalizeText(payload.fullName);
  const address = normalizeText(payload.address);
  const phone = normalizeText(payload.phone);
  const meterNumber = normalizeText(payload.meterNumber);

  assertRequired(fullName, "Full name");
  assertRequired(address, "Address");
  assertRequired(phone, "Phone number");
  assertRequired(meterNumber, "Meter number");

  const existingMeter = db
    .prepare("SELECT id FROM customers WHERE meter_number = ?")
    .get(meterNumber);

  if (existingMeter) {
    throw new Error("Meter number already exists.");
  }

  const result = db
    .prepare(
      `INSERT INTO customers (customer_code, full_name, address, phone, meter_number)
       VALUES ('', ?, ?, ?, ?)`
    )
    .run(fullName, address, phone, meterNumber);

  const customerId = Number(result.lastInsertRowid);
  const customerCode = toCustomerCode(customerId);

  db.prepare(
    "UPDATE customers SET customer_code = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(customerCode, customerId);

  return getCustomerById(customerId);
}

function updateCustomer(payload = {}) {
  const db = getDatabase();

  const customerId = Number(payload.customerId);
  const fullName = normalizeText(payload.fullName);
  const address = normalizeText(payload.address);
  const phone = normalizeText(payload.phone);
  const meterNumber = normalizeText(payload.meterNumber);

  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new Error("Invalid customer ID.");
  }

  assertRequired(fullName, "Full name");
  assertRequired(address, "Address");
  assertRequired(phone, "Phone number");
  assertRequired(meterNumber, "Meter number");

  const existingCustomer = getCustomerById(customerId);
  if (!existingCustomer) {
    throw new Error("Customer was not found.");
  }

  const meterConflict = db
    .prepare("SELECT id FROM customers WHERE meter_number = ? AND id != ?")
    .get(meterNumber, customerId);

  if (meterConflict) {
    throw new Error("Meter number already exists.");
  }

  db.prepare(
    `UPDATE customers
     SET full_name = ?, address = ?, phone = ?, meter_number = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(fullName, address, phone, meterNumber, customerId);

  return getCustomerById(customerId);
}

function removeCustomer(payload = {}) {
  const db = getDatabase();
  const customerId = Number(payload.customerId);

  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new Error("Invalid customer ID.");
  }

  const existingCustomer = getCustomerById(customerId);
  if (!existingCustomer) {
    throw new Error("Customer was not found.");
  }

  const outstandingBalance = db
    .prepare("SELECT COALESCE(SUM(remaining_balance), 0) AS amount FROM bills WHERE customer_id = ?")
    .get(customerId).amount;

  if (Number(outstandingBalance) > 0) {
    throw new Error("Cannot delete customer with pending dues.");
  }

  db.prepare("DELETE FROM customers WHERE id = ?").run(customerId);

  return { deleted: true };
}

function getCustomerOverview(payload = {}) {
  const db = getDatabase();
  const customerId = Number(payload.customerId);

  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new Error("Invalid customer ID.");
  }

  const customer = getCustomerById(customerId);
  if (!customer) {
    throw new Error("Customer was not found.");
  }

  const bills = db
    .prepare(
      `SELECT
         id,
         bill_date,
         previous_reading,
         current_reading,
         units_consumed,
         rate_used,
         total_amount,
         amount_paid,
         remaining_balance,
         payment_status
       FROM bills
       WHERE customer_id = ?
       ORDER BY bill_date DESC, id DESC`
    )
    .all(customerId);

  const payments = db
    .prepare(
      `SELECT
         p.id,
         p.payment_date,
         p.amount,
         p.note,
         p.bill_id,
         b.bill_date
       FROM payments p
       INNER JOIN bills b ON b.id = p.bill_id
       WHERE p.customer_id = ?
       ORDER BY p.payment_date DESC, p.id DESC`
    )
    .all(customerId);

  const summary = db
    .prepare(
      `SELECT
         COALESCE(SUM(total_amount), 0) AS total_billed,
         COALESCE(SUM(amount_paid), 0) AS total_paid,
         COALESCE(SUM(remaining_balance), 0) AS total_outstanding
       FROM bills
       WHERE customer_id = ?`
    )
    .get(customerId);

  const currentDueRow = db
    .prepare(
      `SELECT remaining_balance
       FROM bills
       WHERE customer_id = ? AND remaining_balance > 0
       ORDER BY bill_date DESC, id DESC
       LIMIT 1`
    )
    .get(customerId);

  return {
    customer,
    summary: {
      totalBilled: Number(summary.total_billed),
      totalPaid: Number(summary.total_paid),
      totalOutstanding: Number(summary.total_outstanding),
      currentDueAmount: currentDueRow ? Number(currentDueRow.remaining_balance) : 0
    },
    bills,
    payments
  };
}

module.exports = {
  listCustomers,
  createCustomer,
  updateCustomer,
  removeCustomer,
  getCustomerOverview
};
