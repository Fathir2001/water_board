const dayjs = require("dayjs");

const { getDatabase } = require("../db/database");
const { assertPositiveNumber, assertRequired, normalizeText } = require("../utils/validators");

const LANGUAGE_OPTIONS = ["en", "ta"];

function getRawSetting(db, key, fallbackValue = "") {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
  if (!row) {
    return fallbackValue;
  }
  return row.value;
}

function setRawSetting(db, key, value) {
  db.prepare(
    `INSERT INTO settings (key, value)
     VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(key, String(value));
}

function getSettings() {
  const db = getDatabase();
  const currentRate = Number(getRawSetting(db, "current_rate", 0));
  const backupIntervalDays = Number(getRawSetting(db, "backup_interval_days", 7));
  const lastBackupAt = getRawSetting(db, "last_backup_at", "");
  const language = getRawSetting(db, "language", "en");

  return {
    currentRate,
    backupIntervalDays,
    lastBackupAt,
    language: LANGUAGE_OPTIONS.includes(language) ? language : "en"
  };
}

function updateRate(payload = {}) {
  const db = getDatabase();
  const rate = assertPositiveNumber(payload.rate, "Rate per unit", { allowZero: false });

  setRawSetting(db, "current_rate", rate);

  return getSettings();
}

function updateBackupConfig(payload = {}) {
  const db = getDatabase();
  const backupIntervalDays = assertPositiveNumber(payload.backupIntervalDays, "Backup interval", {
    allowZero: false
  });

  if (!Number.isInteger(backupIntervalDays)) {
    throw new Error("Backup interval must be a whole number.");
  }

  if (backupIntervalDays > 365) {
    throw new Error("Backup interval cannot be greater than 365 days.");
  }

  setRawSetting(db, "backup_interval_days", backupIntervalDays);

  return getSettings();
}

function updateLanguage(payload = {}) {
  const db = getDatabase();
  const language = normalizeText(payload.language);

  assertRequired(language, "Language");

  if (!LANGUAGE_OPTIONS.includes(language)) {
    throw new Error("Unsupported language selected.");
  }

  setRawSetting(db, "language", language);

  return getSettings();
}

function registerBackupEvent(backupPath, backupType) {
  const db = getDatabase();
  const normalizedPath = normalizeText(backupPath);
  const normalizedType = normalizeText(backupType);

  if (!normalizedPath) {
    return;
  }

  db.prepare("INSERT INTO backup_logs (backup_path, backup_type) VALUES (?, ?)").run(
    normalizedPath,
    normalizedType || "manual"
  );

  setRawSetting(db, "last_backup_at", dayjs().format("YYYY-MM-DDTHH:mm:ss"));
}

function getBackupReminder() {
  const settings = getSettings();

  if (!settings.lastBackupAt) {
    return {
      due: true,
      daysSinceLastBackup: null,
      backupIntervalDays: settings.backupIntervalDays
    };
  }

  const lastBackupDate = dayjs(settings.lastBackupAt);
  if (!lastBackupDate.isValid()) {
    return {
      due: true,
      daysSinceLastBackup: null,
      backupIntervalDays: settings.backupIntervalDays
    };
  }

  const daysSinceLastBackup = dayjs().diff(lastBackupDate, "day");

  return {
    due: daysSinceLastBackup >= settings.backupIntervalDays,
    daysSinceLastBackup,
    backupIntervalDays: settings.backupIntervalDays
  };
}

module.exports = {
  getSettings,
  updateRate,
  updateBackupConfig,
  updateLanguage,
  getBackupReminder,
  registerBackupEvent
};
