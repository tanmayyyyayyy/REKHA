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
$env:REKHA_V2_FINANCIAL_PROFILE = 'true'
$env:REKHA_V2_PAYMENT_INSIGHTS = 'true'
# Generate once, then keep this same secret in a local environment file outside Git.
$env:REKHA_PROFILE_RECIPIENT_KEY = '<stable random secret>'
python -m uvicorn main:app --host 127.0.0.1 --port 8001 --no-access-log
```

In another PowerShell window:

```powershell
cd frontend
npm ci
$env:VITE_REKHA_V2_ENABLED = 'true'
$env:VITE_REKHA_V2_STATEMENT_IMPORT = 'true'
$env:VITE_REKHA_V2_FINANCIAL_ANALYTICS = 'true'
$env:VITE_REKHA_V2_FINANCIAL_PROFILE = 'true'
$env:VITE_REKHA_V2_PAYMENT_INSIGHTS = 'true'
$env:VITE_API_URL = 'http://127.0.0.1:8001'
$env:REKHA_LOCAL_API_PORT = '8001'
npm run dev -- --host 127.0.0.1 --port 5174
```

Open `http://127.0.0.1:5174/statements`. If the API uses another port, set
`REKHA_LOCAL_API_PORT` before starting Vite. The development proxy targets
127.0.0.1.

Unlock or create a vault, import and confirm a fictional CSV/XLSX statement,
then sign in with a local REKHA payer account. Select the checkbox to allow
processing by the local backend and choose **Apply filters and analyze**.
Change dates or category and apply again. Try search, category corrections,
recurrence details, frequency views and PDF export. Generate or refresh a
versioned saved profile, reload it, and delete its versions. Locking the vault
ends the statement view.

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

Average daily and weekly expenditure averages periods with debit activity.
Saved profile reliability is descriptive coverage metadata based on sample size
and date span. It is not a risk score. Saved profile versions retain aggregate
and owner-scoped keyed recipient references in the local application database;
recipient names are not persisted in new versions. Row-level transaction
history remains in the encrypted browser vault. Customers can
retrieve the latest or a numbered version and delete all saved versions. The
profile endpoints require an authenticated payer, enforce owner-scoped queries,
and accept loopback connections only. Keep this local database in a protected
user directory; this feature does not claim database-at-rest encryption.

Profile endpoints (enabled with `REKHA_V2_FINANCIAL_PROFILE=true`):

- `POST /api/financial-profile/generate` creates the first version.
- `POST /api/financial-profile/refresh` stores a new version from current confirmed rows.
- `GET /api/financial-profile` retrieves the latest version; `?version=N` retrieves a specific one.
- `DELETE /api/financial-profile` deletes every saved version for the signed-in customer.
- `GET /api/financial-profile/payment-insights-status` reports whether the payment-insights feature flag is active for this local API.
- `POST /api/financial-profile/recipient-insights` accepts the current recipient name and returns only its matching count, total and last date. It requires an authenticated payer and the payment-insights flag.

All amount statistics include credits and debits unless explicitly labelled
outgoing. Percentiles use linear interpolation and round to integer paise.
Average daily and weekly expenditure use periods with debit activity only;
they are not calendar-day averages across inactive periods. Recurring payment
and recipient summaries describe history and assign no trust, suspicion, or
fraud label.

## Phase 3B payment insights

In Lakshman Bank, enter a simulated transfer amount and beneficiary. The
optional payment insights card loads only the authenticated customer's saved
profile and requests one exact recipient match. It does not send statement rows
or change the existing transfer review and confirmation flow. If no profile is
available, open My Financial Profile, unlock the encrypted local vault, analyze
and save it. To refresh an old profile, use the same page and refresh from the
unlocked vault. Matching is exact after case and whitespace normalization; a
no-match message means only that no exact label matched.

Manual walkthrough: start both local services with all flags below enabled. Sign
in on `/statements`, unlock the demo vault, import fictional transactions with
at least two outgoing rows, analyze, and save the profile. Open `/lakshman`,
start the fictional bank account, and choose **Make a transfer**. Change the
beneficiary and amount and verify the comparison values update. Review the
recipient count, total and last date for a matched statement recipient; use a
different name to confirm a neutral no-match message. Click **Review transfer
with REKHA** and verify the existing review response remains. Cancel and confirm
no demo debit was recorded, then repeat and confirm a permitted simulated
transfer to verify the existing path still works. Repeat with each front-end
flag off to confirm the insights card disappears while transfers remain
available.

The card appears only when both `VITE_REKHA_V2_FINANCIAL_PROFILE=true` and
`VITE_REKHA_V2_PAYMENT_INSIGHTS=true` are set. The backend also requires
`REKHA_V2_ENABLED=true`, `REKHA_V2_STATEMENT_IMPORT=true`,
`REKHA_V2_FINANCIAL_PROFILE=true`, and `REKHA_V2_PAYMENT_INSIGHTS=true`. Keep
`REKHA_PROFILE_RECIPIENT_KEY` stable and secret so saved recipient references
continue matching after restart. The analytics page can show recipient names
while the encrypted vault is unlocked; persisted profile summaries use generic
labels.

The profile reports descriptive account totals and distributions. It does not
label transactions as suspicious or create fraud alerts.

Test with `python -m pytest -q` from `backend`, and `npm test` and `npm run
build` from `frontend`. The analytics feature flags default to off. Automated
fixtures use fictional transactions only.
