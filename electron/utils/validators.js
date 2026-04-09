function assertRequired(value, fieldName) {
  if (value === undefined || value === null || String(value).trim() === "") {
    throw new Error(`${fieldName} is required.`);
  }
}

function assertPositiveNumber(value, fieldName, { allowZero = false } = {}) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    throw new Error(`${fieldName} must be a valid number.`);
  }
  if (allowZero) {
    if (numericValue < 0) {
      throw new Error(`${fieldName} cannot be negative.`);
    }
  } else if (numericValue <= 0) {
    throw new Error(`${fieldName} must be greater than zero.`);
  }
  return numericValue;
}

function normalizeText(value) {
  return String(value || "").trim();
}

function roundCurrency(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function assertDateLike(value, fieldName) {
  assertRequired(value, fieldName);
  const stringValue = String(value);
  const date = new Date(stringValue);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`${fieldName} is not a valid date.`);
  }
  return stringValue;
}

module.exports = {
  assertRequired,
  assertPositiveNumber,
  normalizeText,
  roundCurrency,
  assertDateLike
};
