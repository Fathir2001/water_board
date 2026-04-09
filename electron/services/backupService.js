const fs = require("fs");
const path = require("path");
const dayjs = require("dayjs");

const { getDatabase, replaceDatabaseFile } = require("../db/database");
const { registerBackupEvent } = require("./settingsService");

function ensureDirectory(directoryPath) {
  if (!directoryPath || !fs.existsSync(directoryPath)) {
    throw new Error("Backup directory does not exist.");
  }

  const stats = fs.statSync(directoryPath);
  if (!stats.isDirectory()) {
    throw new Error("Backup path must be a directory.");
  }
}

function toSqlitePath(filePath) {
  return String(filePath).replace(/'/g, "''");
}

function exportDatabase(payload = {}) {
  const db = getDatabase();
  const directoryPath = payload.directoryPath;

  ensureDirectory(directoryPath);

  const backupFileName = `water_board_backup_${dayjs().format("YYYYMMDD_HHmmss")}.db`;
  const backupPath = path.join(directoryPath, backupFileName);

  db.pragma("wal_checkpoint(FULL)");
  db.exec(`VACUUM INTO '${toSqlitePath(backupPath)}'`);

  registerBackupEvent(backupPath, "manual");

  return {
    backupPath,
    fileName: backupFileName
  };
}

function restoreDatabase(payload = {}) {
  const backupFilePath = payload.backupFilePath;

  if (!backupFilePath || !fs.existsSync(backupFilePath)) {
    throw new Error("Backup file does not exist.");
  }

  const extension = path.extname(backupFilePath).toLowerCase();
  if (![".db", ".sqlite", ".sqlite3"].includes(extension)) {
    throw new Error("Unsupported backup file format.");
  }

  replaceDatabaseFile(backupFilePath);
  registerBackupEvent(backupFilePath, "restore");

  return {
    restored: true,
    backupFilePath
  };
}

module.exports = {
  exportDatabase,
  restoreDatabase
};
