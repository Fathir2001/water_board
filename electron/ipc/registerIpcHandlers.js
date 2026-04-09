const { ipcMain, dialog } = require("electron");

const { login, changePassword } = require("../services/authService");
const { getDashboardStats } = require("../services/dashboardService");
const {
  listCustomers,
  createCustomer,
  updateCustomer,
  removeCustomer,
  getCustomerOverview
} = require("../services/customerService");
const { listReadings, getPreviousReading, createReading } = require("../services/meterReadingService");
const { listBills } = require("../services/billingService");
const { listPayments, createPayment } = require("../services/paymentService");
const {
  getDailyCollections,
  getMonthlyCollections,
  getPendingPaymentsReport
} = require("../services/reportService");
const {
  getSettings,
  updateRate,
  updateBackupConfig,
  updateLanguage,
  getBackupReminder
} = require("../services/settingsService");
const { exportDatabase, restoreDatabase } = require("../services/backupService");

function withResponse(channel, handler) {
  ipcMain.removeHandler(channel);

  ipcMain.handle(channel, async (_event, payload = {}) => {
    try {
      const data = await handler(payload);
      return {
        success: true,
        data
      };
    } catch (error) {
      console.error(`[IPC:${channel}]`, error);
      return {
        success: false,
        error: error.message || "Unexpected error"
      };
    }
  });
}

function registerIpcHandlers() {
  withResponse("auth:login", login);
  withResponse("auth:changePassword", changePassword);

  withResponse("dashboard:getStats", () => getDashboardStats());

  withResponse("customers:list", listCustomers);
  withResponse("customers:getById", getCustomerOverview);
  withResponse("customers:create", createCustomer);
  withResponse("customers:update", updateCustomer);
  withResponse("customers:remove", removeCustomer);

  withResponse("readings:list", listReadings);
  withResponse("readings:getPrevious", getPreviousReading);
  withResponse("readings:create", createReading);

  withResponse("bills:list", listBills);

  withResponse("payments:list", listPayments);
  withResponse("payments:create", createPayment);

  withResponse("reports:dailyCollections", getDailyCollections);
  withResponse("reports:monthlyCollections", getMonthlyCollections);
  withResponse("reports:pendingPayments", () => getPendingPaymentsReport());

  withResponse("settings:get", () => getSettings());
  withResponse("settings:updateRate", updateRate);
  withResponse("settings:updateBackupConfig", updateBackupConfig);
  withResponse("settings:updateLanguage", updateLanguage);
  withResponse("settings:getBackupReminder", () => getBackupReminder());

  withResponse("backup:selectBackupDirectory", async () => {
    const result = await dialog.showOpenDialog({
      properties: ["openDirectory", "createDirectory"],
      title: "Select backup destination (USB or local folder)"
    });

    return {
      cancelled: result.canceled,
      directoryPath: result.canceled ? "" : result.filePaths[0]
    };
  });

  withResponse("backup:selectBackupFile", async () => {
    const result = await dialog.showOpenDialog({
      properties: ["openFile"],
      title: "Select backup file to restore",
      filters: [
        {
          name: "SQLite backup",
          extensions: ["db", "sqlite", "sqlite3"]
        }
      ]
    });

    return {
      cancelled: result.canceled,
      backupFilePath: result.canceled ? "" : result.filePaths[0]
    };
  });

  withResponse("backup:exportDatabase", exportDatabase);
  withResponse("backup:restoreDatabase", restoreDatabase);
}

module.exports = {
  registerIpcHandlers
};
