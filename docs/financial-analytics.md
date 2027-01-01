# My Financial Profile

The profile reads confirmed rows from the existing statement vault. Files and
file passwords stay in the browser. After you sign in with a local REKHA account
and consent, rows are posted to a loopback-only FastAPI endpoint for a
calculation. The endpoint does not write transaction rows to the database.
Manual category corrections are saved in the existing encrypted browser vault.
PDF reports are generated on-device and omit recipient names.

## Run locally on Windows

Install backend dependencies in the existing Python environment first. Start
the local API from the repository root:

```powershell
cd backend
$env:REKHA_V2_ENABLED = 'true'
$env:REKHA_V2_STATEMENT_IMPORT = 'true'
$env:REKHA_V2_FINANCIAL_ANALYTICS = 'true'
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --no-access-log
```

In another PowerShell window:

```powershell
cd frontend
npm ci
$env:VITE_REKHA_V2_ENABLED = 'true'
$env:VITE_REKHA_V2_STATEMENT_IMPORT = 'true'
npm run dev -- --host 127.0.0.1
```

Open `http://127.0.0.1:5173/statements`. If the API uses another port, set
`REKHA_LOCAL_API_PORT` before starting Vite. The development proxy targets
127.0.0.1.

Unlock or create a vault, import and confirm a fictional CSV/XLSX statement,
then sign in with a local REKHA payer account. Select the checkbox to allow
processing by the local backend and choose **Apply filters and analyze**.
Change dates or category and apply again. Try search, category corrections,
recurrence details, frequency views and PDF export. Locking the vault ends the
session view.

## Interpretation

All currency values use integer paise. Percentiles use linear interpolation
between sorted amounts and round half up to a paise. Weekly periods start on
Monday. Credit and debit totals describe account movement. Categories are
description-based estimates unless the customer changes them. Refund and
transfer labels require matching description terms; unmatched entries stay
unknown. Recurrence is a descriptive pattern based on three consecutive months
with similar monthly median amounts. The activity heatmap appears when at least
ten timezone-aware timestamps are available. Offset-free imported ISO timestamps
are interpreted as IST. Date-only rows do not count as timestamped.

The profile reports descriptive account totals and distributions. It does not
label transactions as suspicious or create fraud alerts.

Test with `python -m pytest -q` from `backend`, and `npm test` and `npm run
build` from `frontend`. The analytics feature flags default to off. Automated
fixtures use fictional transactions only.
