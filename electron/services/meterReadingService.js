const dayjs = require("dayjs");

const { getDatabase } = require("../db/database");
const {
  assertRequired,
  assertPositiveNumber,
  assertDateLike,
  roundCurrency
} = require("../utils/validators");

function getPreviousReading(payload = {}) {
  const db = getDatabase();
  const customerId = Number(payload.customerId);

  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new Error("Invalid customer ID.");
  }

  const previousRow = db
    .prepare(
      `SELECT current_reading
       FROM meter_readings
       WHERE customer_id = ?
       ORDER BY reading_date DESC, id DESC
       LIMIT 1`
    )
    .get(customerId);

  return {
    customerId,
    previousReading: previousRow ? Number(previousRow.current_reading) : 0
  };
}

function listReadings(payload = {}) {
  const db = getDatabase();
  const searchTerm = String(payload.searchTerm || "").trim().toLowerCase();

  let rows = db
    .prepare(
      `SELECT
         mr.id,
         mr.customer_id,
         c.customer_code,
         c.full_name,
         c.meter_number,
         mr.reading_date,
         mr.previous_reading,
         mr.current_reading,
         mr.units_consumed
       FROM meter_readings mr
       INNER JOIN customers c ON c.id = mr.customer_id
       ORDER BY mr.reading_date DESC, mr.id DESC`
    )
    .all();

  if (searchTerm) {
    rows = rows.filter((row) => {
      const searchable = [
        row.customer_code,
        row.full_name,
        row.meter_number,
        row.reading_date,
        row.current_reading
      ]
        .join(" ")
        .toLowerCase();

      return searchable.includes(searchTerm);
    });
  }

  return rows;
}

function createReading(payload = {}) {
  const db = getDatabase();

  const customerId = Number(payload.customerId);
  const currentReading = assertPositiveNumber(payload.currentReading, "Current reading", {
    allowZero: true
  });
  const readingDate = payload.readingDate
    ? assertDateLike(payload.readingDate, "Reading date")
    : dayjs().format("YYYY-MM-DD");

  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new Error("Invalid customer ID.");
  }

  const customer = db
    .prepare("SELECT id FROM customers WHERE id = ?")
    .get(customerId);

  if (!customer) {
    throw new Error("Customer was not found.");
  }

  const executeTransaction = db.transaction(() => {
    const previousRow = db
      .prepare(
        `SELECT current_reading
         FROM meter_readings
         WHERE customer_id = ?
         ORDER BY reading_date DESC, id DESC
         LIMIT 1`
      )
      .get(customerId);

    const previousReading = previousRow ? Number(previousRow.current_reading) : 0;

    if (currentReading < previousReading) {
      throw new Error("Current reading cannot be less than previous reading.");
    }

    const unitsConsumed = roundCurrency(currentReading - previousReading);

    const rateRow = db.prepare("SELECT value FROM settings WHERE key = 'current_rate'").get();
    const rateUsed = Number(rateRow ? rateRow.value : 0);

    if (!Number.isFinite(rateUsed) || rateUsed <= 0) {
      throw new Error("Invalid unit rate configured in settings.");
    }

    const totalAmount = roundCurrency(unitsConsumed * rateUsed);

    const readingResult = db
      .prepare(
        `INSERT INTO meter_readings
          (customer_id, reading_date, previous_reading, current_reading, units_consumed)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(customerId, readingDate, previousReading, currentReading, unitsConsumed);

    const meterReadingId = Number(readingResult.lastInsertRowid);

    const billResult = db
      .prepare(
        `INSERT INTO bills
          (customer_id, meter_reading_id, bill_date, previous_reading, current_reading, units_consumed, rate_used, total_amount, amount_paid, remaining_balance, payment_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        customerId,
        meterReadingId,
        readingDate,
        previousReading,
        currentReading,
        unitsConsumed,
        rateUsed,
        totalAmount,
        0,
        totalAmount,
        "Unpaid"
      );

    return {
      readingId: meterReadingId,
      billId: Number(billResult.lastInsertRowid),
      customerId,
      readingDate,
      previousReading,
      currentReading,
      unitsConsumed,
      rateUsed,
      totalAmount,
      paymentStatus: "Unpaid"
    };
  });

  return executeTransaction();
}

module.exports = {
  getPreviousReading,
  listReadings,
  createReading
};
