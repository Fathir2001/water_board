# Sample Test Data

Sample data is seeded automatically on first run from:

- `electron/db/schema.js`

## Default Admin

- Username: `admin`
- Password: `admin123`

Change this password immediately from Settings -> Security.

## Sample Customers

1. `CUST-0001` - Arul Kumar - `MTR-1001`
2. `CUST-0002` - Meena Devi - `MTR-1002`
3. `CUST-0003` - Ravi Shankar - `MTR-1003`

## Sample Billing/Payments Snapshot

- Customer 1:
  - March bill fully paid
  - April bill unpaid
- Customer 2:
  - April bill partially paid
- Customer 3:
  - April bill unpaid

This gives immediate test coverage for:
- Paid accounts
- Partially paid accounts
- Unpaid accounts
- Pending payment reports
- Dashboard totals
