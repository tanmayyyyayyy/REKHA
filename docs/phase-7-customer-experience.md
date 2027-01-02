# Phase 7 — Customer experience and dashboard

## Scope and design

Phase 7 keeps the previous animated landing experience at `/` and adds a
customer overview at `/home` plus a settings and privacy route. The landing page
retains its previous `rekha-logo-ui.png` mark and design, with one added link to
the new dashboard. The dashboard, statement page, shared shell and Lakshman
simulation use the same REKHA logo asset; Lakshman Bank keeps its bank wordmark
alongside the REKHA mark. Existing statement import, financial analytics,
payment, scanner, activity and recovery routes remain available. The main
visual language uses REKHA teal for primary actions, restrained blue for
information, amber for notices, and red for urgent help. Spacing, card and
control tokens are shared from `frontend/src/index.css`; the new dashboard has
responsive light and dark themes.

The desktop overview uses a persistent navigation rail. At phone widths it
switches to a compact header and fixed primary navigation. The page keeps a
clear distinction between statement-derived customer information and the
fictional Demo Centre.

## Data flow and privacy

The dashboard does not query or send statement rows to an API. A customer
enters the local vault name and passphrase; `accessVault` decrypts the
IndexedDB vault in the browser. Dashboard totals and monthly chart series are
calculated in integer paise from the decrypted rows. Locking the overview
discards the dashboard's in-memory reference. Unknown directions do not count
as credits or debits. The dashboard does not call a historical statement
balance a current balance.

An empty or locked vault shows no invented figures. The Demo Centre is reached
through a separate, explicitly fictional action and its values are not mixed
into this page.

## Shared navigation, preferences and pages

- Shared sidebar pages now include Financial Insights and Settings and
  privacy. The main desktop route sections remain available.
- Header controls persist English/Hindi and light/dark preferences locally.
  Language changes are propagated to the payment review, scanner, recovery,
  Lakshman Bank and Guardian page where those modules already have translations.
- Settings links to the existing vault, scanner evidence, incident and
  security activity controls. It reports enabled Phase 7 feature flags and
  states that payments are simulated, audio transcription is unavailable,
  experimental transaction models are rejected, and backend database-at-rest
  encryption remains a deployment blocker.
- Existing evidence deletion, vault deletion, profile management and incident
  deletion controls remain in their existing feature pages. Settings does not
  claim a single action deletes all user data.
- Route-level lazy loading now keeps statement import, scanner, recovery,
  payment, demo, and other heavy modules out of the initial app route bundle.
  The dashboard's Recharts module is loaded only when there is dated statement
  activity to chart.

## Accessibility and responsive review

The dashboard uses labeled form fields, named navigation landmarks, visible
focus styles, an accessible chart description, descriptive quick-action links,
and textual explanations for account data and limitations. The existing
global reduced-motion rule is retained. Layouts were visually reviewed at
360, 390, 768, 1024 and 1440 CSS pixels. The landing, dashboard, statement
vault, payment, scanner, recovery, settings, demo, Guardian, intelligence,
investigation, merchant checkout and Lakshman Bank routes were opened in the
browser. Browser screenshots were captured and inspected during review, but
this session did not expose a screenshot-to-file export, so no image files are
included in the repository.

Some older feature forms remain English-only or retain their own page styles.
The inherited language setting updates modules with existing Hindi copy, but
this phase does not provide a complete translation of every incident form or
all legacy strings. The shell theme controls work across the dashboard and
shared shell; legacy custom page cards can retain their own light surfaces.
These are known UI consistency gaps rather than claims of complete
application-wide localization or theming.

## Performance

Measured production build output (`npm run build`):

| Asset | Minified size | Gzip size |
| --- | ---: | ---: |
| Initial app entry chunk | 188.28 kB | 62.22 kB |
| Dashboard page chunk | 18.71 kB | 6.05 kB |
| Lazy dashboard chart chunk | 435.11 kB | 126.03 kB |

The previous route implementation produced an 828.44 kB initial chunk in the
same build environment. After route splitting, no JavaScript chunk exceeded
Vite's 500 kB warning threshold. PDF worker output remains a separate asset and
is not included in the initial dashboard route. Browser CPU, heap and network
load latency were not instrumented, so no such measurements are claimed.

## Verification

- Backend: 104 tests passed (one existing Starlette/httpx deprecation warning).
- Frontend: 29 tests passed, including three new dashboard summary tests for
  paise precision, unknown directions, missing dates and empty input.
- ML workspace: 7 checks passed.
- Production build: passed with no over-500 kB chunk warning after lazy route
  splitting.
- Git whitespace check: run before the final commit.
- Local visual review: dashboard at five requested widths; settings at mobile
  and desktop; scanner, payment and recovery routes opened. Light/dark theme
  and English/Hindi controls were exercised.

## Feature flags and local use

The dashboard itself is available at `/` and `/home`. The local startup script
`start-rekha.ps1` enables the existing statement, financial profile, payment
insights, scanner and recovery flags. Existing APIs and simulated payment
logic are unchanged. Use **Financial Insights** to import or inspect a
statement, or unlock the local vault on the overview to see only aggregate
totals and monthly cash flow.

## Files changed

- `frontend/src/pages/PublicHome.jsx` (restored prior landing; dashboard link)
- `frontend/src/pages/CustomerDashboard.jsx`
- `frontend/src/pages/CustomerDashboard.css`
- `frontend/src/dashboard/summary.js`
- `frontend/src/dashboard/summary.test.js`
- `frontend/src/dashboard/DashboardMonthlyChart.jsx`
- `frontend/src/pages/SettingsPage.jsx`
- `frontend/src/App.jsx`
- `frontend/src/components/SidebarLayout.jsx`
- `frontend/src/index.css`
- `frontend/package.json`
- Shared logo use in `StatementImport.jsx` / `.css` and `LakshmanBank.jsx` / `.css`.
- Language preference integration in `ProductFlow.jsx`, `ScamScanner.jsx`,
  `RecoveryCentre.jsx`, `LakshmanBank.jsx` and `OpsPages.jsx`.
- `DEVELOPMENT_PLAN.md`

Pre-existing statement-mapping edits in `frontend/src/pages/StatementImport.jsx`
were preserved; Phase 7 adds only the shared REKHA logo and overview link in
that page header.

## Manual walkthrough

1. Open `http://127.0.0.1:5174/` for the retained landing page. Select **My
   Dashboard** or open `http://127.0.0.1:5174/home` for the new overview.
2. Use the dashboard theme and language buttons; open Settings and privacy
   to review the saved language, feature states and known limitations.
3. Unlock a vault using its local name and passphrase. The overview displays
   aggregate credits/debits and monthly activity from that vault only. Choose
   **Lock vault** to remove it from the dashboard view.
4. Select Financial Insights to open the existing statement workflow and
   detailed analytics. No statement is required to open the rest of REKHA.
5. Open Payment Check, Scam Scanner, Recovery, or the explicitly fictional
   Demo Centre from the navigation.
