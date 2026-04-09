const fs = require("fs");
const path = require("path");
const { app } = require("electron");
const Database = require("better-sqlite3");

const { runMigrations, seedInitialData } = require("./schema");

let databaseInstance = null;
let databasePath = "";

function getDataDirectory() {
  const dataDir = path.join(app.getPath("userData"), "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return dataDir;
}

function getDatabasePath() {
  if (!databasePath) {
    databasePath = path.join(getDataDirectory(), "water_board.db");
  }
  return databasePath;
}

function initializeDatabase() {
  if (databaseInstance) {
    return databaseInstance;
  }

  const dbPath = getDatabasePath();
  databaseInstance = new Database(dbPath);
  databaseInstance.pragma("foreign_keys = ON");

  runMigrations(databaseInstance);
  seedInitialData(databaseInstance);

  return databaseInstance;
}

function getDatabase() {
  if (!databaseInstance) {
    return initializeDatabase();
  }
  return databaseInstance;
}

function closeDatabase() {
  if (databaseInstance) {
    databaseInstance.close();
    databaseInstance = null;
  }
}

function withTransaction(workFn) {
  const db = getDatabase();
  const transaction = db.transaction(workFn);
  return (...args) => transaction(...args);
}

function replaceDatabaseFile(sourceFilePath) {
  if (!sourceFilePath || !fs.existsSync(sourceFilePath)) {
    throw new Error("Backup file does not exist.");
  }

  const targetPath = getDatabasePath();
  closeDatabase();

  fs.copyFileSync(sourceFilePath, targetPath);

  initializeDatabase();
}

module.exports = {
  initializeDatabase,
  getDatabase,
  closeDatabase,
  getDatabasePath,
  withTransaction,
  replaceDatabaseFile
};
