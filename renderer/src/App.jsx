import React, { useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import { jsPDF } from "jspdf";

import { translations } from "./i18n/translations";
import appLogo from "./assets/logos/app-logo.png";

const NAV_ITEMS = [
  { key: "dashboard", labelKey: "dashboard" },
  { key: "customers", labelKey: "customers" },
  { key: "meterReadings", labelKey: "meterReadings" },
  { key: "billing", labelKey: "billing" },
  { key: "payments", labelKey: "payments" },
  { key: "reports", labelKey: "reports" },
  { key: "settings", labelKey: "settings" }
];

function getErrorMessage(error) {
  if (!error) {
    return "Unexpected error.";
  }
  if (typeof error === "string") {
    return error;
  }
  return error.message || "Unexpected error.";
}

async function invokeApi(apiMethod, payload) {
  if (typeof apiMethod !== "function") {
    throw new Error("Electron API bridge is unavailable.");
  }

  const response = await apiMethod(payload);
  if (!response || !response.success) {
    throw new Error(response?.error || "Operation failed.");
  }

  return response.data;
}

function formatCurrency(value) {
  return `Rs. ${Number(value || 0).toFixed(2)}`;
}

function statusClass(status) {
  const normalized = String(status || "").toLowerCase();

  if (normalized.includes("paid") && !normalized.includes("partially")) {
    return "status-chip paid";
  }
  if (normalized.includes("partially")) {
    return "status-chip partial";
  }
  return "status-chip unpaid";
}

function App() {
  const [admin, setAdmin] = useState(null);
  const [activePage, setActivePage] = useState("dashboard");
  const [language, setLanguage] = useState("en");
  const [settings, setSettings] = useState({
    currentRate: 0,
    backupIntervalDays: 7,
    lastBackupAt: "",
    language: "en"
  });
  const [backupReminder, setBackupReminder] = useState({
    due: false,
    daysSinceLastBackup: null,
    backupIntervalDays: 7
  });
  const [toast, setToast] = useState(null);
  const [refreshToken, setRefreshToken] = useState(0);

  const hasBridge = Boolean(window.api);

  const t = (key) => {
    return translations[language]?.[key] || translations.en[key] || key;
  };

  const notify = (message, type = "success") => {
    setToast({ message, type });
  };

  const onError = (error) => {
    notify(getErrorMessage(error), "error");
  };

  const triggerRefresh = () => {
    setRefreshToken((previous) => previous + 1);
  };

  const loadSettings = async () => {
    if (!hasBridge) {
      return;
    }

    try {
      const data = await invokeApi(window.api.settings.get);
      setSettings(data);
      if (data.language) {
        setLanguage(data.language);
      }
    } catch (error) {
      onError(error);
    }
  };

  const loadBackupReminder = async () => {
    if (!hasBridge || !admin) {
      return;
    }

    try {
      const reminder = await invokeApi(window.api.settings.getBackupReminder);
      setBackupReminder(reminder);
    } catch (error) {
      onError(error);
    }
  };

  useEffect(() => {
    loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (admin) {
      loadBackupReminder();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin, refreshToken]);

  useEffect(() => {
    if (!toast) {
      return undefined;
    }

    const timeoutId = setTimeout(() => {
      setToast(null);
    }, 3500);

    return () => clearTimeout(timeoutId);
  }, [toast]);

  const handleLogin = async ({ username, password }) => {
    const loginResult = await invokeApi(window.api.auth.login, {
      username,
      password
    });

    setAdmin(loginResult);
    setActivePage("dashboard");
    notify(`${t("success")}: ${t("login")}`);
    await loadSettings();
    triggerRefresh();
  };

  const handleLanguageChange = async (nextLanguage) => {
    try {
      await invokeApi(window.api.settings.updateLanguage, { language: nextLanguage });
      setLanguage(nextLanguage);
      setSettings((previous) => ({
        ...previous,
        language: nextLanguage
      }));
    } catch (error) {
      onError(error);
    }
  };

  const handleLogout = () => {
    setAdmin(null);
    setActivePage("dashboard");
  };

  const pageProps = {
    t,
    onError,
    notify,
    refreshToken,
    onDataChanged: triggerRefresh
  };

  if (!hasBridge) {
    return (
      <div className="bridge-error-screen">
        <h1>{t("appTitle")}</h1>
        <p>Electron preload bridge is unavailable. Run this app through Electron.</p>
      </div>
    );
  }

  if (!admin) {
    return (
      <LoginPage
        t={t}
        language={language}
        onLanguageChange={handleLanguageChange}
        onLogin={handleLogin}
        onError={onError}
      />
    );
  }

  return (
    <div className="app-shell">
      <Sidebar
        t={t}
        admin={admin}
        activePage={activePage}
        onNavigate={setActivePage}
        onLogout={handleLogout}
      />

      <main className="app-content">
        <header className="topbar">
          <div>
            <h1>{t("appTitle")}</h1>
            <p>{t("appSubtitle")}</p>
          </div>

          <div className="topbar-actions">
            <label className="inline-label" htmlFor="language-selector">
              {t("language")}
            </label>
            <select
              id="language-selector"
              className="input"
              value={language}
              onChange={(event) => handleLanguageChange(event.target.value)}
            >
              <option value="en">{t("english")}</option>
              <option value="ta">{t("tamil")}</option>
            </select>
            <button className="btn btn-secondary" type="button" onClick={handleLogout}>
              {t("logout")}
            </button>
          </div>
        </header>

        {backupReminder.due ? (
          <div className="backup-banner">
            <div>
              <strong>{t("backupReminder")}</strong>
              <p>{t("backupDueMessage")}</p>
            </div>
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => setActivePage("settings")}
            >
              {t("openSettings")}
            </button>
          </div>
        ) : null}

        <section className="page-surface">
          {activePage === "dashboard" ? (
            <DashboardPage {...pageProps} onOpenSettings={() => setActivePage("settings")} />
          ) : null}

          {activePage === "customers" ? <CustomersPage {...pageProps} /> : null}
          {activePage === "meterReadings" ? <MeterReadingsPage {...pageProps} /> : null}
          {activePage === "billing" ? <BillingPage {...pageProps} /> : null}
          {activePage === "payments" ? <PaymentsPage {...pageProps} /> : null}
          {activePage === "reports" ? <ReportsPage {...pageProps} /> : null}
          {activePage === "settings" ? (
            <SettingsPage
              {...pageProps}
              settings={settings}
              admin={admin}
              language={language}
              onLanguageChange={handleLanguageChange}
              onSettingsChanged={loadSettings}
            />
          ) : null}
        </section>
      </main>

      {toast ? (
        <div className={`toast ${toast.type === "error" ? "error" : "success"}`}>{toast.message}</div>
      ) : null}
    </div>
  );
}

function LoginPage({ t, language, onLanguageChange, onLogin, onError }) {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("admin123");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);

    try {
      await onLogin({ username, password });
    } catch (error) {
      onError(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-screen">
      <div className="login-panel">
        <div className="login-header">
          <img src={appLogo} alt="Water Board System logo" className="login-logo" />
          <h1>{t("appTitle")}</h1>
          <p>{t("appSubtitle")}</p>
        </div>

        <form className="form-grid" onSubmit={handleSubmit}>
          <label>{t("username")}</label>
          <input
            className="input"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
          />

          <label>{t("password")}</label>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />

          <label>{t("language")}</label>
          <select
            className="input"
            value={language}
            onChange={(event) => onLanguageChange(event.target.value)}
          >
            <option value="en">{t("english")}</option>
            <option value="ta">{t("tamil")}</option>
          </select>

          <button className="btn btn-primary" type="submit" disabled={loading}>
            {loading ? `${t("login")}...` : t("signIn")}
          </button>
        </form>

        <p className="muted-text">{t("defaultCredentials")}</p>
      </div>
    </div>
  );
}

function Sidebar({ t, admin, activePage, onNavigate, onLogout }) {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <img src={appLogo} alt="Water Board System logo" className="brand-logo" />
        <h2>{t("appTitle")}</h2>
        <p>{admin.username}</p>
      </div>

      <nav className="sidebar-nav">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`nav-item ${activePage === item.key ? "active" : ""}`}
            onClick={() => onNavigate(item.key)}
          >
            {t(item.labelKey)}
          </button>
        ))}
      </nav>

      <button type="button" className="btn btn-secondary sidebar-logout" onClick={onLogout}>
        {t("logout")}
      </button>
    </aside>
  );
}

function DashboardPage({ t, onError, refreshToken, onOpenSettings }) {
  const [stats, setStats] = useState({
    totalCustomers: 0,
    totalCollected: 0,
    totalOutstanding: 0,
    paidCustomers: 0,
    pendingCustomers: 0,
    todayCollection: 0,
    recentPayments: []
  });

  const loadStats = async () => {
    try {
      const data = await invokeApi(window.api.dashboard.getStats);
      setStats(data);
    } catch (error) {
      onError(error);
    }
  };

  useEffect(() => {
    loadStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshToken]);

  const chartData = useMemo(() => {
    const grouped = new Map();

    for (const payment of stats.recentPayments || []) {
      const day = payment.payment_date;
      const runningValue = grouped.get(day) || 0;
      grouped.set(day, runningValue + Number(payment.amount));
    }

    const entries = Array.from(grouped.entries())
      .map(([date, amount]) => ({ date, amount }))
      .slice(0, 6)
      .reverse();

    const maxAmount = entries.reduce((max, row) => Math.max(max, row.amount), 1);

    return {
      entries,
      maxAmount
    };
  }, [stats.recentPayments]);

  return (
    <div className="page-grid">
      <div className="metric-grid">
        <MetricCard title={t("totalCustomers")} value={stats.totalCustomers} />
        <MetricCard title={t("totalCollected")} value={formatCurrency(stats.totalCollected)} />
        <MetricCard title={t("totalOutstanding")} value={formatCurrency(stats.totalOutstanding)} />
        <MetricCard title={t("todayCollection")} value={formatCurrency(stats.todayCollection)} />
        <MetricCard title={t("paidCustomers")} value={stats.paidCustomers} />
        <MetricCard title={t("pendingCustomers")} value={stats.pendingCustomers} />
      </div>

      <div className="card">
        <div className="card-head">
          <h3>{t("recentPayments")}</h3>
          <button type="button" className="btn btn-secondary" onClick={onOpenSettings}>
            {t("openSettings")}
          </button>
        </div>

        {chartData.entries.length === 0 ? (
          <p className="muted-text">{t("noData")}</p>
        ) : (
          <div className="bar-chart">
            {chartData.entries.map((entry) => (
              <div key={entry.date} className="bar-item">
                <div
                  className="bar-value"
                  style={{ height: `${(entry.amount / chartData.maxAmount) * 100}%` }}
                />
                <span>{entry.date.slice(5)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <h3>{t("recentPayments")}</h3>
        <DataTable
          headers={[
            t("customerCode"),
            t("fullName"),
            t("paymentDate"),
            t("paymentAmount")
          ]}
          rows={(stats.recentPayments || []).map((payment) => [
            payment.customer_code,
            payment.full_name,
            payment.payment_date,
            formatCurrency(payment.amount)
          ])}
          emptyText={t("noData")}
        />
      </div>
    </div>
  );
}

function MetricCard({ title, value }) {
  return (
    <article className="metric-card">
      <p>{title}</p>
      <h2>{value}</h2>
    </article>
  );
}

function CustomersPage({ t, onError, notify, onDataChanged, refreshToken }) {
  const [customers, setCustomers] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("full_name");
  const [sortDirection, setSortDirection] = useState("asc");
  const [editingCustomerId, setEditingCustomerId] = useState(null);
  const [formState, setFormState] = useState({
    fullName: "",
    address: "",
    phone: "",
    meterNumber: ""
  });
  const [overview, setOverview] = useState(null);

  const loadCustomers = async () => {
    try {
      const data = await invokeApi(window.api.customers.list, {
        searchTerm,
        statusFilter,
        sortBy,
        sortDirection
      });
      setCustomers(data);
    } catch (error) {
      onError(error);
    }
  };

  useEffect(() => {
    loadCustomers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, statusFilter, sortBy, sortDirection, refreshToken]);

  const resetForm = () => {
    setFormState({
      fullName: "",
      address: "",
      phone: "",
      meterNumber: ""
    });
    setEditingCustomerId(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    try {
      if (editingCustomerId) {
        await invokeApi(window.api.customers.update, {
          customerId: editingCustomerId,
          ...formState
        });
        notify(t("recordUpdated"));
      } else {
        await invokeApi(window.api.customers.create, formState);
        notify(t("recordCreated"));
      }

      resetForm();
      setOverview(null);
      loadCustomers();
      onDataChanged();
    } catch (error) {
      onError(error);
    }
  };

  const handleEdit = (customer) => {
    setEditingCustomerId(customer.id);
    setFormState({
      fullName: customer.full_name,
      address: customer.address,
      phone: customer.phone,
      meterNumber: customer.meter_number
    });
  };

  const handleDelete = async (customer) => {
    const confirmed = window.confirm(`Delete ${customer.full_name}?`);
    if (!confirmed) {
      return;
    }

    try {
      await invokeApi(window.api.customers.remove, { customerId: customer.id });
      notify(t("recordDeleted"));
      if (overview?.customer?.id === customer.id) {
        setOverview(null);
      }
      loadCustomers();
      onDataChanged();
    } catch (error) {
      onError(error);
    }
  };

  const handleViewAccount = async (customer) => {
    try {
      const data = await invokeApi(window.api.customers.getById, { customerId: customer.id });
      setOverview(data);
    } catch (error) {
      onError(error);
    }
  };

  return (
    <div className="page-grid two-columns">
      <div className="card">
        <h3>{editingCustomerId ? t("updateCustomer") : t("addCustomer")}</h3>

        <form className="form-grid" onSubmit={handleSubmit}>
          <label>{t("fullName")}</label>
          <input
            className="input"
            value={formState.fullName}
            onChange={(event) =>
              setFormState((previous) => ({ ...previous, fullName: event.target.value }))
            }
            required
          />

          <label>{t("address")}</label>
          <textarea
            className="input"
            value={formState.address}
            onChange={(event) =>
              setFormState((previous) => ({ ...previous, address: event.target.value }))
            }
            required
          />

          <label>{t("phone")}</label>
          <input
            className="input"
            value={formState.phone}
            onChange={(event) =>
              setFormState((previous) => ({ ...previous, phone: event.target.value }))
            }
            required
          />

          <label>{t("meterNumber")}</label>
          <input
            className="input"
            value={formState.meterNumber}
            onChange={(event) =>
              setFormState((previous) => ({ ...previous, meterNumber: event.target.value }))
            }
            required
          />

          <div className="inline-actions">
            <button className="btn btn-primary" type="submit">
              {t("save")}
            </button>
            <button className="btn btn-secondary" type="button" onClick={resetForm}>
              {t("reset")}
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="toolbar-row">
          <input
            className="input"
            placeholder={t("search")}
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />

          <select
            className="input"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="all">{t("all")}</option>
            <option value="pending">{t("pending")}</option>
            <option value="paid">{t("paid")}</option>
          </select>

          <select className="input" value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
            <option value="full_name">{t("fullName")}</option>
            <option value="customer_code">{t("customerCode")}</option>
            <option value="meter_number">{t("meterNumber")}</option>
            <option value="outstanding_balance">{t("outstandingBalance")}</option>
          </select>

          <select
            className="input"
            value={sortDirection}
            onChange={(event) => setSortDirection(event.target.value)}
          >
            <option value="asc">ASC</option>
            <option value="desc">DESC</option>
          </select>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("customerCode")}</th>
                <th>{t("fullName")}</th>
                <th>{t("meterNumber")}</th>
                <th>{t("phone")}</th>
                <th>{t("outstandingBalance")}</th>
                <th>{t("status")}</th>
                <th>{t("actions")}</th>
              </tr>
            </thead>
            <tbody>
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty-row">
                    {t("noData")}
                  </td>
                </tr>
              ) : (
                customers.map((customer) => (
                  <tr key={customer.id}>
                    <td>{customer.customer_code}</td>
                    <td>{customer.full_name}</td>
                    <td>{customer.meter_number}</td>
                    <td>{customer.phone}</td>
                    <td>{formatCurrency(customer.outstanding_balance)}</td>
                    <td>
                      <span className={statusClass(customer.account_status)}>{customer.account_status}</span>
                    </td>
                    <td>
                      <div className="inline-actions compact">
                        <button
                          className="btn btn-secondary"
                          type="button"
                          onClick={() => handleEdit(customer)}
                        >
                          {t("edit")}
                        </button>
                        <button
                          className="btn btn-danger"
                          type="button"
                          onClick={() => handleDelete(customer)}
                        >
                          {t("delete")}
                        </button>
                        <button
                          className="btn btn-primary"
                          type="button"
                          onClick={() => handleViewAccount(customer)}
                        >
                          {t("viewAccount")}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {overview ? (
        <div className="card full-width">
          <h3>
            {t("accountOverview")} - {overview.customer.full_name} ({overview.customer.customer_code})
          </h3>

          <div className="overview-grid">
            <MetricCard title={t("totalBilled")} value={formatCurrency(overview.summary.totalBilled)} />
            <MetricCard title={t("totalPaid")} value={formatCurrency(overview.summary.totalPaid)} />
            <MetricCard
              title={t("outstandingBalance")}
              value={formatCurrency(overview.summary.totalOutstanding)}
            />
            <MetricCard
              title={t("currentDueAmount")}
              value={formatCurrency(overview.summary.currentDueAmount)}
            />
          </div>

          <h4>{t("billingHistory")}</h4>
          <DataTable
            headers={[
              t("billDate"),
              t("unitsConsumed"),
              t("rateUsed"),
              t("totalAmount"),
              t("paymentStatus"),
              t("remainingBalance")
            ]}
            rows={overview.bills.map((bill) => [
              bill.bill_date,
              bill.units_consumed,
              bill.rate_used,
              formatCurrency(bill.total_amount),
              bill.payment_status,
              formatCurrency(bill.remaining_balance)
            ])}
            emptyText={t("noData")}
          />

          <h4>{t("paymentHistory")}</h4>
          <DataTable
            headers={[t("paymentDate"), t("paymentAmount"), t("note"), t("billDate")]}
            rows={overview.payments.map((payment) => [
              payment.payment_date,
              formatCurrency(payment.amount),
              payment.note || "-",
              payment.bill_date
            ])}
            emptyText={t("noData")}
          />
        </div>
      ) : null}
    </div>
  );
}

function MeterReadingsPage({ t, onError, notify, onDataChanged, refreshToken }) {
  const [customers, setCustomers] = useState([]);
  const [readings, setReadings] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [previousReading, setPreviousReading] = useState(0);
  const [currentReading, setCurrentReading] = useState("");
  const [readingDate, setReadingDate] = useState(dayjs().format("YYYY-MM-DD"));

  const loadData = async () => {
    try {
      const [customerRows, readingRows] = await Promise.all([
        invokeApi(window.api.customers.list, {
          searchTerm: "",
          statusFilter: "all",
          sortBy: "full_name",
          sortDirection: "asc"
        }),
        invokeApi(window.api.readings.list, { searchTerm })
      ]);

      setCustomers(customerRows);
      setReadings(readingRows);
    } catch (error) {
      onError(error);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, refreshToken]);

  useEffect(() => {
    if (!customerId) {
      setPreviousReading(0);
      return;
    }

    const fetchPrevious = async () => {
      try {
        const previous = await invokeApi(window.api.readings.getPrevious, {
          customerId: Number(customerId)
        });
        setPreviousReading(previous.previousReading);
      } catch (error) {
        onError(error);
      }
    };

    fetchPrevious();
  }, [customerId, onError]);

  const submitReading = async (event) => {
    event.preventDefault();

    try {
      await invokeApi(window.api.readings.create, {
        customerId: Number(customerId),
        readingDate,
        currentReading: Number(currentReading)
      });

      notify(t("recordCreated"));
      setCurrentReading("");
      onDataChanged();
      loadData();

      if (customerId) {
        const previous = await invokeApi(window.api.readings.getPrevious, {
          customerId: Number(customerId)
        });
        setPreviousReading(previous.previousReading);
      }
    } catch (error) {
      onError(error);
    }
  };

  return (
    <div className="page-grid two-columns">
      <div className="card">
        <h3>{t("enterReading")}</h3>

        <form className="form-grid" onSubmit={submitReading}>
          <label>{t("customer")}</label>
          <select
            className="input"
            value={customerId}
            onChange={(event) => setCustomerId(event.target.value)}
            required
          >
            <option value="">-- {t("selectBill")} --</option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.customer_code} - {customer.full_name}
              </option>
            ))}
          </select>

          <label>{t("previousReading")}</label>
          <input className="input" value={previousReading} readOnly />

          <label>{t("currentReading")}</label>
          <input
            className="input"
            type="number"
            min="0"
            step="0.01"
            value={currentReading}
            onChange={(event) => setCurrentReading(event.target.value)}
            required
          />

          <label>{t("readingDate")}</label>
          <input
            className="input"
            type="date"
            value={readingDate}
            onChange={(event) => setReadingDate(event.target.value)}
            required
          />

          <button className="btn btn-primary" type="submit">
            {t("save")}
          </button>
        </form>
      </div>

      <div className="card">
        <div className="toolbar-row">
          <input
            className="input"
            placeholder={t("search")}
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
        </div>

        <h3>{t("readingsLog")}</h3>
        <DataTable
          headers={[
            t("readingDate"),
            t("customerCode"),
            t("fullName"),
            t("previousReading"),
            t("currentReading"),
            t("unitsConsumed")
          ]}
          rows={readings.map((reading) => [
            reading.reading_date,
            reading.customer_code,
            reading.full_name,
            reading.previous_reading,
            reading.current_reading,
            reading.units_consumed
          ])}
          emptyText={t("noData")}
        />
      </div>
    </div>
  );
}

function BillingPage({ t, onError, refreshToken }) {
  const [bills, setBills] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const loadBills = async () => {
    try {
      const data = await invokeApi(window.api.bills.list, {
        searchTerm,
        statusFilter
      });
      setBills(data);
    } catch (error) {
      onError(error);
    }
  };

  useEffect(() => {
    loadBills();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, statusFilter, refreshToken]);

  return (
    <div className="page-grid">
      <div className="card">
        <div className="toolbar-row">
          <input
            className="input"
            placeholder={t("search")}
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />

          <select
            className="input"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="all">{t("all")}</option>
            <option value="Unpaid">{t("unpaid")}</option>
            <option value="Partially Paid">{t("partiallyPaid")}</option>
            <option value="Paid">{t("paid")}</option>
          </select>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("billDate")}</th>
                <th>{t("customerCode")}</th>
                <th>{t("fullName")}</th>
                <th>{t("unitsConsumed")}</th>
                <th>{t("rateUsed")}</th>
                <th>{t("totalAmount")}</th>
                <th>{t("amountPaid")}</th>
                <th>{t("remainingBalance")}</th>
                <th>{t("paymentStatus")}</th>
              </tr>
            </thead>
            <tbody>
              {bills.length === 0 ? (
                <tr>
                  <td colSpan={9} className="empty-row">
                    {t("noData")}
                  </td>
                </tr>
              ) : (
                bills.map((bill) => (
                  <tr key={bill.id}>
                    <td>{bill.bill_date}</td>
                    <td>{bill.customer_code}</td>
                    <td>{bill.full_name}</td>
                    <td>{bill.units_consumed}</td>
                    <td>{formatCurrency(bill.rate_used)}</td>
                    <td>{formatCurrency(bill.total_amount)}</td>
                    <td>{formatCurrency(bill.amount_paid)}</td>
                    <td>{formatCurrency(bill.remaining_balance)}</td>
                    <td>
                      <span className={statusClass(bill.payment_status)}>{bill.payment_status}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function PaymentsPage({ t, onError, notify, onDataChanged, refreshToken }) {
  const [openBills, setOpenBills] = useState([]);
  const [payments, setPayments] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");

  const [billId, setBillId] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(dayjs().format("YYYY-MM-DD"));
  const [note, setNote] = useState("");

  const loadData = async () => {
    try {
      const [openBillRows, paymentRows] = await Promise.all([
        invokeApi(window.api.bills.list, {
          statusFilter: "open",
          searchTerm: ""
        }),
        invokeApi(window.api.payments.list, {
          searchTerm
        })
      ]);

      setOpenBills(openBillRows);
      setPayments(paymentRows);

      if (openBillRows.length === 0) {
        setBillId("");
      }
    } catch (error) {
      onError(error);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, refreshToken]);

  const selectedBill = useMemo(() => {
    return openBills.find((bill) => Number(bill.id) === Number(billId));
  }, [openBills, billId]);

  const submitPayment = async (event) => {
    event.preventDefault();

    try {
      await invokeApi(window.api.payments.create, {
        billId: Number(billId),
        amount: Number(amount),
        paymentDate,
        note
      });

      notify(t("paymentSaved"));
      setAmount("");
      setNote("");
      onDataChanged();
      loadData();
    } catch (error) {
      onError(error);
    }
  };

  return (
    <div className="page-grid two-columns">
      <div className="card">
        <h3>{t("createPayment")}</h3>

        <form className="form-grid" onSubmit={submitPayment}>
          <label>{t("selectBill")}</label>
          <select
            className="input"
            value={billId}
            onChange={(event) => setBillId(event.target.value)}
            required
          >
            <option value="">-- {t("openBills")} --</option>
            {openBills.map((bill) => (
              <option key={bill.id} value={bill.id}>
                {bill.customer_code} - {bill.full_name} ({formatCurrency(bill.remaining_balance)})
              </option>
            ))}
          </select>

          <label>{t("remainingBalance")}</label>
          <input
            className="input"
            value={selectedBill ? formatCurrency(selectedBill.remaining_balance) : "-"}
            readOnly
          />

          <label>{t("paymentAmount")}</label>
          <input
            className="input"
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            required
          />

          <label>{t("paymentDate")}</label>
          <input
            className="input"
            type="date"
            value={paymentDate}
            onChange={(event) => setPaymentDate(event.target.value)}
            required
          />

          <label>{t("note")}</label>
          <textarea
            className="input"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />

          <button className="btn btn-primary" type="submit">
            {t("save")}
          </button>
        </form>
      </div>

      <div className="card">
        <div className="toolbar-row">
          <input
            className="input"
            placeholder={t("search")}
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
        </div>

        <h3>{t("paymentHistory")}</h3>
        <DataTable
          headers={[
            t("paymentDate"),
            t("customerCode"),
            t("fullName"),
            t("paymentAmount"),
            t("note")
          ]}
          rows={payments.map((payment) => [
            payment.payment_date,
            payment.customer_code,
            payment.full_name,
            formatCurrency(payment.amount),
            payment.note || "-"
          ])}
          emptyText={t("noData")}
        />
      </div>
    </div>
  );
}

function ReportsPage({ t, onError, refreshToken }) {
  const [dailyDate, setDailyDate] = useState(dayjs().format("YYYY-MM-DD"));
  const [month, setMonth] = useState(dayjs().format("YYYY-MM"));

  const [dailyData, setDailyData] = useState({
    date: dailyDate,
    totalCollected: 0,
    payments: []
  });

  const [monthlyData, setMonthlyData] = useState({
    month,
    totalCollected: 0,
    paymentCount: 0,
    dailyBreakdown: [],
    payments: []
  });

  const [pendingData, setPendingData] = useState({
    totalPendingAmount: 0,
    pendingCount: 0,
    pendingBills: []
  });

  const loadDaily = async () => {
    try {
      const data = await invokeApi(window.api.reports.dailyCollections, { date: dailyDate });
      setDailyData(data);
    } catch (error) {
      onError(error);
    }
  };

  const loadMonthly = async () => {
    try {
      const data = await invokeApi(window.api.reports.monthlyCollections, { month });
      setMonthlyData(data);
    } catch (error) {
      onError(error);
    }
  };

  const loadPending = async () => {
    try {
      const data = await invokeApi(window.api.reports.pendingPayments);
      setPendingData(data);
    } catch (error) {
      onError(error);
    }
  };

  useEffect(() => {
    loadDaily();
    loadMonthly();
    loadPending();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshToken]);

  const exportPendingPdf = () => {
    const pdf = new jsPDF();
    let currentY = 16;

    pdf.setFontSize(14);
    pdf.text("Pending Payments Report", 14, currentY);
    currentY += 8;

    pdf.setFontSize(10);
    pdf.text(`Generated: ${dayjs().format("YYYY-MM-DD HH:mm")}`, 14, currentY);
    currentY += 8;
    pdf.text(`Total Pending Amount: ${formatCurrency(pendingData.totalPendingAmount)}`, 14, currentY);
    currentY += 8;

    for (const bill of pendingData.pendingBills) {
      const line = `${bill.bill_date} | ${bill.customer_code} | ${bill.full_name} | ${formatCurrency(
        bill.remaining_balance
      )}`;

      if (currentY > 280) {
        pdf.addPage();
        currentY = 16;
      }

      pdf.text(line, 14, currentY);
      currentY += 6;
    }

    pdf.save("pending-payments-report.pdf");
  };

  return (
    <div className="page-grid two-columns">
      <div className="card">
        <h3>{t("dailyCollections")}</h3>

        <div className="toolbar-row">
          <input
            className="input"
            type="date"
            value={dailyDate}
            onChange={(event) => setDailyDate(event.target.value)}
          />
          <button className="btn btn-primary" type="button" onClick={loadDaily}>
            {t("refresh")}
          </button>
        </div>

        <p>
          {t("totalCollected")}: <strong>{formatCurrency(dailyData.totalCollected)}</strong>
        </p>

        <DataTable
          headers={[t("paymentDate"), t("customerCode"), t("fullName"), t("paymentAmount")]}
          rows={dailyData.payments.map((payment) => [
            payment.payment_date,
            payment.customer_code,
            payment.full_name,
            formatCurrency(payment.amount)
          ])}
          emptyText={t("noData")}
        />
      </div>

      <div className="card">
        <h3>{t("monthlyCollections")}</h3>

        <div className="toolbar-row">
          <input
            className="input"
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
          />
          <button className="btn btn-primary" type="button" onClick={loadMonthly}>
            {t("refresh")}
          </button>
        </div>

        <p>
          {t("totalCollected")}: <strong>{formatCurrency(monthlyData.totalCollected)}</strong>
        </p>

        <DataTable
          headers={[t("selectDate"), t("totalCollected")]}
          rows={monthlyData.dailyBreakdown.map((entry) => [entry.date, formatCurrency(entry.amount)])}
          emptyText={t("noData")}
        />
      </div>

      <div className="card full-width">
        <div className="card-head">
          <h3>{t("pendingPaymentsReport")}</h3>
          <div className="inline-actions compact">
            <button className="btn btn-secondary" type="button" onClick={loadPending}>
              {t("refresh")}
            </button>
            <button className="btn btn-primary" type="button" onClick={exportPendingPdf}>
              {t("exportPdf")}
            </button>
          </div>
        </div>

        <p>
          {t("totalOutstanding")}: <strong>{formatCurrency(pendingData.totalPendingAmount)}</strong>
        </p>

        <DataTable
          headers={[
            t("billDate"),
            t("customerCode"),
            t("fullName"),
            t("phone"),
            t("remainingBalance"),
            t("paymentStatus")
          ]}
          rows={pendingData.pendingBills.map((bill) => [
            bill.bill_date,
            bill.customer_code,
            bill.full_name,
            bill.phone,
            formatCurrency(bill.remaining_balance),
            bill.payment_status
          ])}
          emptyText={t("noData")}
        />
      </div>
    </div>
  );
}

function SettingsPage({
  t,
  onError,
  notify,
  settings,
  language,
  onLanguageChange,
  onSettingsChanged,
  onDataChanged,
  admin
}) {
  const [rate, setRate] = useState(settings.currentRate || 0);
  const [backupIntervalDays, setBackupIntervalDays] = useState(settings.backupIntervalDays || 7);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  useEffect(() => {
    setRate(settings.currentRate || 0);
    setBackupIntervalDays(settings.backupIntervalDays || 7);
  }, [settings]);

  const updateRate = async () => {
    try {
      await invokeApi(window.api.settings.updateRate, { rate: Number(rate) });
      notify(t("recordUpdated"));
      await onSettingsChanged();
      onDataChanged();
    } catch (error) {
      onError(error);
    }
  };

  const updateBackupSchedule = async () => {
    try {
      await invokeApi(window.api.settings.updateBackupConfig, {
        backupIntervalDays: Number(backupIntervalDays)
      });
      notify(t("recordUpdated"));
      await onSettingsChanged();
    } catch (error) {
      onError(error);
    }
  };

  const exportBackup = async () => {
    try {
      const selection = await invokeApi(window.api.backup.selectBackupDirectory);
      if (selection.cancelled || !selection.directoryPath) {
        return;
      }

      await invokeApi(window.api.backup.exportDatabase, {
        directoryPath: selection.directoryPath
      });

      notify(t("backupCompleted"));
      onDataChanged();
    } catch (error) {
      onError(error);
    }
  };

  const restoreBackup = async () => {
    try {
      const selection = await invokeApi(window.api.backup.selectBackupFile);
      if (selection.cancelled || !selection.backupFilePath) {
        return;
      }

      const confirmed = window.confirm("Restore selected backup and replace current database?");
      if (!confirmed) {
        return;
      }

      await invokeApi(window.api.backup.restoreDatabase, {
        backupFilePath: selection.backupFilePath
      });

      notify(t("restoreCompleted"));
      await onSettingsChanged();
      onDataChanged();
    } catch (error) {
      onError(error);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();

    try {
      await invokeApi(window.api.auth.changePassword, {
        adminId: admin.id,
        currentPassword,
        newPassword
      });

      setCurrentPassword("");
      setNewPassword("");
      notify(t("recordUpdated"));
    } catch (error) {
      onError(error);
    }
  };

  return (
    <div className="page-grid two-columns">
      <div className="card">
        <h3>{t("changeRate")}</h3>

        <div className="form-grid">
          <label>{t("ratePerUnit")}</label>
          <input
            className="input"
            type="number"
            min="0.01"
            step="0.01"
            value={rate}
            onChange={(event) => setRate(event.target.value)}
          />

          <button className="btn btn-primary" type="button" onClick={updateRate}>
            {t("save")}
          </button>
        </div>
      </div>

      <div className="card">
        <h3>{t("language")}</h3>

        <div className="form-grid">
          <label>{t("language")}</label>
          <select
            className="input"
            value={language}
            onChange={(event) => onLanguageChange(event.target.value)}
          >
            <option value="en">{t("english")}</option>
            <option value="ta">{t("tamil")}</option>
          </select>
        </div>
      </div>

      <div className="card">
        <h3>{t("updateBackupSchedule")}</h3>

        <div className="form-grid">
          <label>{t("backupIntervalDays")}</label>
          <input
            className="input"
            type="number"
            min="1"
            step="1"
            value={backupIntervalDays}
            onChange={(event) => setBackupIntervalDays(event.target.value)}
          />

          <button className="btn btn-primary" type="button" onClick={updateBackupSchedule}>
            {t("save")}
          </button>
        </div>
      </div>

      <div className="card">
        <h3>{t("backupRestore")}</h3>

        <div className="inline-actions">
          <button className="btn btn-primary" type="button" onClick={exportBackup}>
            {t("exportBackup")}
          </button>
          <button className="btn btn-secondary" type="button" onClick={restoreBackup}>
            {t("restoreBackup")}
          </button>
        </div>
      </div>

      <div className="card full-width">
        <h3>{t("security")}</h3>

        <form className="form-grid" onSubmit={changePassword}>
          <label>{t("currentPassword")}</label>
          <input
            className="input"
            type="password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            required
          />

          <label>{t("newPassword")}</label>
          <input
            className="input"
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            required
          />

          <button className="btn btn-primary" type="submit">
            {t("changePassword")}
          </button>
        </form>
      </div>
    </div>
  );
}

function DataTable({ headers, rows, emptyText }) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={headers.length} className="empty-row">
                {emptyText}
              </td>
            </tr>
          ) : (
            rows.map((cells, rowIndex) => (
              <tr key={`${rowIndex}-${cells.join("-")}`}>
                {cells.map((cell, cellIndex) => (
                  <td key={`${rowIndex}-${cellIndex}`}>{cell}</td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default App;
