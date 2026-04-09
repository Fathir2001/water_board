const { contextBridge, ipcRenderer } = require("electron");

function invoke(channel, payload) {
  return ipcRenderer.invoke(channel, payload);
}

contextBridge.exposeInMainWorld("api", {
  auth: {
    login: (payload) => invoke("auth:login", payload),
    changePassword: (payload) => invoke("auth:changePassword", payload)
  },
  dashboard: {
    getStats: () => invoke("dashboard:getStats")
  },
  customers: {
    list: (payload) => invoke("customers:list", payload),
    getById: (payload) => invoke("customers:getById", payload),
    create: (payload) => invoke("customers:create", payload),
    update: (payload) => invoke("customers:update", payload),
    remove: (payload) => invoke("customers:remove", payload)
  },
  readings: {
    list: (payload) => invoke("readings:list", payload),
    getPrevious: (payload) => invoke("readings:getPrevious", payload),
    create: (payload) => invoke("readings:create", payload)
  },
  bills: {
    list: (payload) => invoke("bills:list", payload)
  },
  payments: {
    list: (payload) => invoke("payments:list", payload),
    create: (payload) => invoke("payments:create", payload)
  },
  reports: {
    dailyCollections: (payload) => invoke("reports:dailyCollections", payload),
    monthlyCollections: (payload) => invoke("reports:monthlyCollections", payload),
    pendingPayments: () => invoke("reports:pendingPayments")
  },
  settings: {
    get: () => invoke("settings:get"),
    updateRate: (payload) => invoke("settings:updateRate", payload),
    updateBackupConfig: (payload) => invoke("settings:updateBackupConfig", payload),
    updateLanguage: (payload) => invoke("settings:updateLanguage", payload),
    getBackupReminder: () => invoke("settings:getBackupReminder")
  },
  backup: {
    selectBackupDirectory: () => invoke("backup:selectBackupDirectory"),
    selectBackupFile: () => invoke("backup:selectBackupFile"),
    exportDatabase: (payload) => invoke("backup:exportDatabase", payload),
    restoreDatabase: (payload) => invoke("backup:restoreDatabase", payload)
  }
});
