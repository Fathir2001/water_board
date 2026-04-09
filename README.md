# Water Board Billing (Offline Desktop App)

Fully offline desktop billing system for a Water Board office, built with Electron + React + Node.js + SQLite.

## Key Highlights

- Runs on a single computer with no internet dependency.
- Local SQLite database file for all records.
- Single admin authentication with hashed password.
- Customer, meter reading, billing, payments, reports, and settings modules.
- English and Tamil language switch in UI.
- Local backup/restore with USB target support (via folder selection).

## Tech Stack

- Desktop Runtime: Electron
- Frontend: React (Vite)
- Backend Logic: Node.js in Electron main process (no external API/server)
- Database: SQLite (using `better-sqlite3`)

## Implemented Modules

1. Customer Management
	- Add/edit/delete customers
	- Auto customer code generation (`CUST-0001` format)
	- Unique meter number enforcement
	- Search/filter/sort support

2. Meter Reading Management
	- Manual reading entry
	- Previous reading auto-fetch
	- Units auto-calculation: `Units = Current - Previous`
	- Validation for invalid reading sequences

3. Billing System
	- Bill auto-generated from each meter reading
	- Rate per unit loaded from settings
	- Full bill data persisted (`rate_used`, `payment_status`, `remaining_balance`, etc.)

4. Payment Management
	- Manual payment entry
	- Partial payment support
	- Overpayment prevention
	- Full payment history with bill linkage

5. Customer Account Overview
	- Profile + billing history + payment history
	- Outstanding totals and current due amount
	- Clear paid vs pending status indicators

6. Dashboard & Reports
	- Dashboard: total customers, collected amount, outstanding amount
	- Daily collections
	- Monthly collections
	- Pending payments report
	- Pending report export to PDF

7. Rate Management
	- Update rate from settings
	- Rate changes apply only to future bills (historical bills preserve `rate_used`)

8. Backup & Restore
	- Export database backup to any selected folder (including USB drives)
	- Restore database from backup file
	- Backup reminder based on configurable interval (days)

## Project Structure

```
.
├── electron/
│   ├── db/
│   ├── ipc/
│   ├── services/
│   ├── utils/
│   ├── main.js
│   └── preload.js
├── renderer/
│   └── src/
│       ├── i18n/
│       ├── App.jsx
│       ├── main.jsx
│       └── styles.css
├── docs/
│   ├── database-schema.md
│   └── sample-test-data.md
├── index.html
├── package.json
└── vite.config.js
```

## Prerequisites

- Node.js 18+ (recommended Node.js 20+)
- npm
- Windows desktop environment for packaging `.exe`

## Setup and Run (Development)

1. Install dependencies:

	```bash
	npm install
	```

2. Start app in development mode:

	```bash
	npm run dev
	```

	This starts Vite and Electron together.

## Build Windows Installer (.exe)

```bash
npm run build
```

Build outputs are generated under:

- `release/WaterBoardBilling-1.0.0.exe`
- `release/win-unpacked/`

## Default Login

- Username: `admin`
- Password: `admin123`

Change the password from Settings after first login.

## Offline Data Storage

- SQLite file path is under Electron user data directory:
  - `<user-data>/data/water_board.db`
- No internet calls or external APIs are used.

## Documentation

- Database schema: `docs/database-schema.md`
- Sample test data: `docs/sample-test-data.md`

## Notes

- If native dependency rebuild is needed on your machine, run:

  ```bash
  npm run postinstall
  ```

- In production signing scenarios, configure code signing before distribution.