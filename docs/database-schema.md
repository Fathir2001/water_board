# Database Schema (SQLite)

This application uses a local SQLite database file stored under Electron user data:

- Path: `%APPDATA%/../Roaming/<app>/data/water_board.db`
- Engine: `better-sqlite3`
- Mode: WAL (`journal_mode = WAL`)
- Foreign keys: enabled (`foreign_keys = ON`)

## Tables

### `settings`
Stores system-wide configuration values.

| Column | Type | Constraints |
|---|---|---|
| `key` | TEXT | PRIMARY KEY |
| `value` | TEXT | NOT NULL |

Typical keys:
- `current_rate`
- `backup_interval_days`
- `last_backup_at`
- `language`

### `admins`
Single local admin account table.

| Column | Type | Constraints |
|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `username` | TEXT | NOT NULL, UNIQUE |
| `password_hash` | TEXT | NOT NULL |
| `created_at` | TEXT | NOT NULL, default `datetime('now')` |

### `customers`
Master customer records.

| Column | Type | Constraints |
|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `customer_code` | TEXT | NOT NULL, UNIQUE (`CUST-0001` format) |
| `full_name` | TEXT | NOT NULL |
| `address` | TEXT | NOT NULL |
| `phone` | TEXT | NOT NULL |
| `meter_number` | TEXT | NOT NULL, UNIQUE |
| `created_at` | TEXT | NOT NULL, default `datetime('now')` |
| `updated_at` | TEXT | NOT NULL, default `datetime('now')` |

### `meter_readings`
Meter entry log per customer.

| Column | Type | Constraints |
|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `customer_id` | INTEGER | NOT NULL, FK -> `customers.id` ON DELETE CASCADE |
| `reading_date` | TEXT | NOT NULL (`YYYY-MM-DD`) |
| `previous_reading` | REAL | NOT NULL, CHECK `>= 0` |
| `current_reading` | REAL | NOT NULL, CHECK `>= 0` |
| `units_consumed` | REAL | NOT NULL, CHECK `>= 0` |
| `created_at` | TEXT | NOT NULL, default `datetime('now')` |

### `bills`
Generated bill rows from readings and current rate.

| Column | Type | Constraints |
|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `customer_id` | INTEGER | NOT NULL, FK -> `customers.id` ON DELETE CASCADE |
| `meter_reading_id` | INTEGER | FK -> `meter_readings.id` ON DELETE SET NULL |
| `bill_date` | TEXT | NOT NULL |
| `previous_reading` | REAL | NOT NULL, CHECK `>= 0` |
| `current_reading` | REAL | NOT NULL, CHECK `>= 0` |
| `units_consumed` | REAL | NOT NULL, CHECK `>= 0` |
| `rate_used` | REAL | NOT NULL, CHECK `>= 0` |
| `total_amount` | REAL | NOT NULL, CHECK `>= 0` |
| `amount_paid` | REAL | NOT NULL, default `0`, CHECK `>= 0` |
| `remaining_balance` | REAL | NOT NULL, CHECK `>= 0` |
| `payment_status` | TEXT | NOT NULL, CHECK in (`Unpaid`, `Partially Paid`, `Paid`) |
| `created_at` | TEXT | NOT NULL, default `datetime('now')` |

### `payments`
Manual payment entries per bill.

| Column | Type | Constraints |
|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `bill_id` | INTEGER | NOT NULL, FK -> `bills.id` ON DELETE CASCADE |
| `customer_id` | INTEGER | NOT NULL, FK -> `customers.id` ON DELETE CASCADE |
| `payment_date` | TEXT | NOT NULL |
| `amount` | REAL | NOT NULL, CHECK `> 0` |
| `note` | TEXT | NULL |
| `created_at` | TEXT | NOT NULL, default `datetime('now')` |

### `backup_logs`
Tracks backup and restore actions.

| Column | Type | Constraints |
|---|---|---|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `backup_path` | TEXT | NOT NULL |
| `backup_type` | TEXT | NOT NULL, CHECK in (`manual`, `restore`) |
| `created_at` | TEXT | NOT NULL, default `datetime('now')` |

## Key Relationships

- `customers (1) -> (many) meter_readings`
- `customers (1) -> (many) bills`
- `customers (1) -> (many) payments`
- `meter_readings (1) -> (0..1) bills`
- `bills (1) -> (many) payments`

## Performance Notes

Indexes are created for common filters and joins:

- `idx_customers_full_name`
- `idx_customers_meter`
- `idx_readings_customer_date`
- `idx_bills_customer_status`
- `idx_bills_bill_date`
- `idx_payments_bill`
- `idx_payments_date`

## Integrity and Validation Rules

- Duplicate `meter_number` prevented at DB level (`UNIQUE`).
- `current_reading < previous_reading` prevented in service logic.
- Overpayment prevented in service logic (`payment <= remaining_balance`).
- All payment and billing totals are stored with 2-decimal rounding.
- Rate changes apply only to future bills by storing `rate_used` in each bill row.
