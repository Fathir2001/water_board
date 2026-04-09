const bcrypt = require("bcryptjs");

const DEFAULT_ADMIN_USERNAME = "admin";
const DEFAULT_ADMIN_PASSWORD = "admin123";
const DEFAULT_RATE_PER_UNIT = 15;

function runMigrations(db) {
  db.pragma("foreign_keys = ON");
  db.pragma("journal_mode = WAL");

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT NOT NULL,
      meter_number TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS meter_readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      reading_date TEXT NOT NULL,
      previous_reading REAL NOT NULL CHECK (previous_reading >= 0),
      current_reading REAL NOT NULL CHECK (current_reading >= 0),
      units_consumed REAL NOT NULL CHECK (units_consumed >= 0),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      meter_reading_id INTEGER,
      bill_date TEXT NOT NULL,
      previous_reading REAL NOT NULL CHECK (previous_reading >= 0),
      current_reading REAL NOT NULL CHECK (current_reading >= 0),
      units_consumed REAL NOT NULL CHECK (units_consumed >= 0),
      rate_used REAL NOT NULL CHECK (rate_used >= 0),
      total_amount REAL NOT NULL CHECK (total_amount >= 0),
      amount_paid REAL NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
      remaining_balance REAL NOT NULL CHECK (remaining_balance >= 0),
      payment_status TEXT NOT NULL CHECK (payment_status IN ('Unpaid', 'Partially Paid', 'Paid')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
      FOREIGN KEY (meter_reading_id) REFERENCES meter_readings(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bill_id INTEGER NOT NULL,
      customer_id INTEGER NOT NULL,
      payment_date TEXT NOT NULL,
      amount REAL NOT NULL CHECK (amount > 0),
      note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (bill_id) REFERENCES bills(id) ON DELETE CASCADE,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS backup_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      backup_path TEXT NOT NULL,
      backup_type TEXT NOT NULL CHECK (backup_type IN ('manual', 'restore')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_customers_full_name ON customers(full_name);
    CREATE INDEX IF NOT EXISTS idx_customers_meter ON customers(meter_number);
    CREATE INDEX IF NOT EXISTS idx_readings_customer_date ON meter_readings(customer_id, reading_date);
    CREATE INDEX IF NOT EXISTS idx_bills_customer_status ON bills(customer_id, payment_status);
    CREATE INDEX IF NOT EXISTS idx_bills_bill_date ON bills(bill_date);
    CREATE INDEX IF NOT EXISTS idx_payments_bill ON payments(bill_id);
    CREATE INDEX IF NOT EXISTS idx_payments_date ON payments(payment_date);
  `);
}

function setSettingIfMissing(db, key, value) {
  const existing = db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
  if (!existing) {
    db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run(key, String(value));
  }
}

function seedAdmin(db) {
  const adminCount = db.prepare("SELECT COUNT(*) AS count FROM admins").get().count;
  if (adminCount > 0) {
    return;
  }

  const passwordHash = bcrypt.hashSync(DEFAULT_ADMIN_PASSWORD, 10);
  db.prepare("INSERT INTO admins (username, password_hash) VALUES (?, ?)").run(
    DEFAULT_ADMIN_USERNAME,
    passwordHash
  );
}

function roundCurrency(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function seedSampleData(db) {
  const customerCount = db.prepare("SELECT COUNT(*) AS count FROM customers").get().count;
  if (customerCount > 0) {
    return;
  }

  const insertCustomer = db.prepare(
    "INSERT INTO customers (customer_code, full_name, address, phone, meter_number) VALUES (?, ?, ?, ?, ?)"
  );

  const customer1 = insertCustomer.run("CUST-0001", "Arul Kumar", "12 Lake Street", "0771000001", "MTR-1001").lastInsertRowid;
  const customer2 = insertCustomer.run("CUST-0002", "Meena Devi", "7 Temple Road", "0771000002", "MTR-1002").lastInsertRowid;
  const customer3 = insertCustomer.run("CUST-0003", "Ravi Shankar", "3 River Lane", "0771000003", "MTR-1003").lastInsertRowid;

  const rate = DEFAULT_RATE_PER_UNIT;

  const insertReading = db.prepare(
    `INSERT INTO meter_readings
      (customer_id, reading_date, previous_reading, current_reading, units_consumed)
      VALUES (?, ?, ?, ?, ?)`
  );

  const insertBill = db.prepare(
    `INSERT INTO bills
      (customer_id, meter_reading_id, bill_date, previous_reading, current_reading, units_consumed, rate_used, total_amount, amount_paid, remaining_balance, payment_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const insertPayment = db.prepare(
    "INSERT INTO payments (bill_id, customer_id, payment_date, amount, note) VALUES (?, ?, ?, ?, ?)"
  );

  const reading1Id = insertReading.run(customer1, "2026-03-01", 0, 120, 120).lastInsertRowid;
  const total1 = roundCurrency(120 * rate);
  const bill1Id = insertBill
    .run(customer1, reading1Id, "2026-03-01", 0, 120, 120, rate, total1, total1, 0, "Paid")
    .lastInsertRowid;
  insertPayment.run(bill1Id, customer1, "2026-03-05", total1, "Sample full payment");

  const reading2Id = insertReading.run(customer1, "2026-04-01", 120, 170, 50).lastInsertRowid;
  const total2 = roundCurrency(50 * rate);
  insertBill.run(customer1, reading2Id, "2026-04-01", 120, 170, 50, rate, total2, 0, total2, "Unpaid");

  const reading3Id = insertReading.run(customer2, "2026-04-01", 0, 90, 90).lastInsertRowid;
  const total3 = roundCurrency(90 * rate);
  const paid3 = 500;
  const remaining3 = roundCurrency(total3 - paid3);
  const bill3Id = insertBill
    .run(
      customer2,
      reading3Id,
      "2026-04-01",
      0,
      90,
      90,
      rate,
      total3,
      paid3,
      remaining3,
      "Partially Paid"
    )
    .lastInsertRowid;
  insertPayment.run(bill3Id, customer2, "2026-04-03", paid3, "Sample partial payment");

  const reading4Id = insertReading.run(customer3, "2026-04-01", 0, 45, 45).lastInsertRowid;
  const total4 = roundCurrency(45 * rate);
  insertBill.run(customer3, reading4Id, "2026-04-01", 0, 45, 45, rate, total4, 0, total4, "Unpaid");
}

function seedInitialData(db) {
  setSettingIfMissing(db, "current_rate", DEFAULT_RATE_PER_UNIT);
  setSettingIfMissing(db, "backup_interval_days", 7);
  setSettingIfMissing(db, "last_backup_at", "");
  setSettingIfMissing(db, "language", "en");

  seedAdmin(db);
  seedSampleData(db);
}

module.exports = {
  DEFAULT_ADMIN_USERNAME,
  DEFAULT_ADMIN_PASSWORD,
  runMigrations,
  seedInitialData
};
