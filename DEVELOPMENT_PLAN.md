# REKHA 2.0 development plan

## Phase 2 — Personal Financial Analytics

Implemented as an opt-in, local financial analytics endpoint and customer
profile page. It uses confirmed statement rows, adds monthly and yearly cash
flows, money statistics, outgoing percentiles, account balances, frequency,
channels, spending categories, recipients, recurrence summaries, and data
completeness. Recharts renders dashboard values returned by the backend. The
PDF is generated locally from the backend response. Customer category changes
are stored in the existing encrypted browser vault. Unknown transactions remain
unknown when the description cannot support a category. Per-transaction outlier
review and fraud classifications are not implemented in this phase.

Verification: 55 backend tests and 10 frontend tests passed. The local profile
route and backend health returned HTTP 200, and a login plus analytics smoke test
using fictional rows passed through the local Vite proxy. The frontend build
with statement flags enabled passed. Vite reports existing large bundles over
500 kB. One Starlette test-client deprecation warning remains.

See `docs/financial-analytics.md` for local startup, data interpretation and
manual test steps.

## Phase 3A — Personal Financial Behaviour Analytics

Implemented as an additive descriptive profile over validated statement rows.
The backend calculates amount statistics and P25/P50/P75/P90/P95/P99, active
debit-day and debit-week means, monthly category totals, recipient amount
summaries, channel amount summaries, and existing cash flow, frequency,
balance, recurrence, category and completeness series. Saved profiles store
aggregate and recipient summaries in owner-scoped, schema-versioned records;
each refresh creates a new monotonically numbered version. Authenticated
customers can retrieve a version or delete all of their saved versions. New
routes are local-loopback-only and controlled by the
`REKHA_V2_FINANCIAL_PROFILE` flag. No transaction classification, trust label,
risk score, or payment decision was added.

The frontend extends the existing statement analytics page with profile
generation, refresh, retrieval and deletion controls; month-wise category
comparisons; recipient/channel amount summaries; and plain-language
explanations of percentiles and active-period spending averages. Existing date
filters, search, history, PDF export and balance/chart views remain available.
The browser vault retains row-level history. Saved summaries retain aggregates
and opaque owner-scoped recipient references, not recipient names. The local
database still needs a protected user directory; database-at-rest encryption
is not implemented by this phase.

Files changed: `backend/rekha_engine/financial_analytics.py`, `db.py`,
`v2_flags.py`, `main.py`; new `financial_profile.py`, `profile_routes.py`, and
Alembic migration `0002_financial_profiles.py`; tests in
`test_financial_analytics.py`, `test_financial_profile.py`, and
`test_v2_contracts.py`; `frontend/src/pages/FinancialAnalytics.jsx` and `.css`,
`frontend/src/financial-analytics/report.js`; `.env.example` and
`docs/financial-analytics.md`.

Verification: 58 backend tests passed; 10 frontend tests passed; Vite production
build passed. The build retains the existing large-chunk warning. The backend
test run retains the Starlette/httpx TestClient deprecation warning. Manual
verification steps are in `docs/financial-analytics.md`.

## Phase 3B — Customer Payment Financial Insights

Implemented a reusable `PaymentFinancialInsights` card on the Lakshman Bank
simulated transfer form. It displays the current amount beside historical
outgoing median and mean, average monthly debit and proposed amount share,
outgoing amount distribution, exact recipient payment count/total/last date,
statement dates and profile update time. Missing profiles link to the existing
statement page. Profiles older than 30 days show a refresh link. The component
is informational and leaves payment review and confirmation logic unchanged.

Saved profile recipient names were reviewed and removed from persisted summary
versions. Owner-scoped HMAC references are stored instead. An authenticated
loopback endpoint receives only the entered recipient name and returns that
one recipient's count, aggregate total and last date; it does not receive
statement rows. The recipient reference key is controlled by
`REKHA_PROFILE_RECIPIENT_KEY`. Preview profiles are redacted and backfilled on
retrieval. Payment insights use separate backend and frontend feature flags
and disappear when either is disabled.

The QR scanner and screenshot OCR imports are dynamic so their libraries load
on demand. The statement workspace and analytics page remain route lazy. Files
changed include backend analytics/profile routes and tests,
`frontend/src/pages/LakshmanBank.jsx`, `ProductFlow.jsx`,
`FinancialAnalytics.jsx`, new `PaymentFinancialInsights.jsx` and CSS,
`frontend/src/payment-insights/`, `frontend/package.json`, `.env.example`, and
`docs/financial-analytics.md`.

Verification: 59 backend tests passed; 15 frontend tests passed; production
build passed without the previous >500 kB JavaScript chunk warning. The
standalone PDF worker remains a separate 1.27 MB asset. The existing Starlette/httpx
TestClient deprecation warning remains. Phase 3B is complete; no later phase
has started.

## Phase 0 baseline

- Source is Tanmay's upstream main at e99811c. This worktree and codex/rekha-2-phase-0 are independent of the existing uncommitted REKHA 2.0 prototype and the mobile PR.
- Reviewed the tracked tree including frontend routes, API callers, fraud modules, storage models, migrations, tests, deployment files and docs. Media and image assets are inventory items. The application is a payment defence sandbox.
- Windows baseline uses Python 3.14.2, Node 24.19.0 and npm 11.17.0. GitHub CI uses Python 3.13 and Node 22.
- Backend with a fresh temporary SQLite database and demo mode off: 45 passed, zero failures. One Starlette warning deprecates the current HTTPX TestClient adapter. Frontend has build verification through Vite and no standalone unit-test script in the baseline. See the verification log below.

## Existing architecture

| Area | Files | Responsibilities |
| --- | --- | --- |
| Frontend shell and entry | frontend/src/main.jsx, App.jsx, index.css, components/ | React, Vite, Tailwind, translations, navigation, health indicator and report modal. VITE_API_URL supports a separate backend, falling back to localhost. |
| Customer and reviewer screens | frontend/src/pages/ | ProductFlow handles pre-payment checks, camera QR, message checking and screenshot OCR. MerchantCheckout and LiveCheckout exercise partner risk APIs. LakshmanBank simulates account events, statement and transfers. InvestigationFlow, ReportDestinations and OpsPages handle review, ledger and Guardian flows. DemoPage and IntelligenceLab expose synthetic scenarios, score evolution and graph. |
| API and security | backend/main.py, rekha_engine/auth.py, partner.py | FastAPI/Pydantic routes, signed demo bearer tokens, roles, partner key checks and in-process throttling/idempotency. The API also has demo, privacy, translation, review, Guardian and alert WebSocket routes. |
| Payment risk | rekha_engine/layer1.py, payment_context.py, config.py | Parses UPI payment intent, checks rules for unusual amount/frequency and recipient/QR signals, and compares submitted refund or invoice evidence. Watchlists are synthetic. |
| Temporal risk | rekha_engine/layer2.py, coercion_dna.py | Uses each event type once with 0 ≤ age < 72 hours. Adds multi-event bonuses, requires a genuine advance declaration for the planned-payment discount, and applies a security-tamper floor. Fuses scores using the larger layer plus a bonus when both meet the threshold. Counterfactual tooling changes the input. |
| Simulation and evaluation | rekha_engine/lakshman.py, benchmark.py, ml_shadow.py, scam_graph.py, backend/scripts/ | Lakshman and live checkout sessions are process-local and demo-gated. Benchmarks and graph are synthetic. Shadow metrics are generated from seeded mock predictions, so their XGBoost label is not evidence of training or performance. |
| Persistence and deployment | rekha_engine/db.py, ledger.py, backend/alembic/, Dockerfiles, docker-compose.yml, frontend/vercel.json, .github/workflows/ci.yml | SQLAlchemy with SQLite fallback and PostgreSQL for Docker. Six tables cover users, revoked tokens, payment checks, rules, investigation cases and the audit ledger. No statement, transaction history, evidence vault or behaviour-profile table exists. Some ownership and reviewer state live in Python maps. |

### Current flow

1. ProductFlow sends amount, payee or QR, answers and optional text comparison fields to POST /api/checks.
2. The server optionally uses previous checks, runs Layer 1 and combines entered or demo bank events through Layer 2. Source-labelled evidence and warnings return to the customer. Payment checks and selected audit fields are written to the current database.
3. POST /v1/assess uses the fused evaluator with partner authentication. Lakshman calls the same evaluator and validates confirmation against the current simulated account state. Neither flow moves money.
4. Integration seam for 2.0 is an additive, versioned adapter beside these handlers. Imported history is separate from earlier payment checks. Relative event ages must come from trusted timestamps at assessment time, with provenance preserved.

## Security and privacy findings

These are static findings on the local baseline, not tests against a hosted target. Do not permit real financial data in the legacy demo.

| Priority | Finding | Required gate before real-data pilot |
| --- | --- | --- |
| Critical | auth.py has a fallback signing secret. Demo mode exposes a sandbox token endpoint and default accounts. partner.py contains sandbox keys, and checkout embeds one in the browser. | Fail closed without deployment credentials, separate demo and private origins, use a reviewed identity provider and server-held scoped partner credentials. |
| Critical | main.py accepts /ws/alerts/{user_id} without binding the path identity to an authenticated caller. Guardian ask has no auth dependency. Guardian reply and investigation access do not consistently enforce owner/link scope. | Enforce tenant/owner checks for HTTP and WebSocket, separate recommendation from payment authority, and test cross-account denials. |
| High | PaymentCheckRow persists payee and assessment, but check ownership is process-local. The privacy routes touch selected maps and do not remove stored checks, cases, or all related records. Audit content can include user-provided reasons and case identifiers. | Inventory stored fields, persist owner scope where needed, use minimal audit references, document retention and verify deletion across storage, caches and backups. |
| High | ProductFlow uses an optional Sarvam translation route. Browser bearer tokens are stored in localStorage. Existing screenshot OCR and frontend assets have a separate dependency-loading flow. | Keep private imports/text outside legacy calls. Require a local-only network check, appropriate auth/session isolation and deployment review before any authorised remote storage. |
| High | Existing API money uses floats or integer rupees. New statement data needs explicit paise and timestamp semantics. In-process idempotency and hold state are not durable across replicas. | Add explicit safe conversion, stable IDs and atomic transitions with database-backed constraints if persistence is enabled. |
| Medium | Public demo endpoints and unauthenticated reporting can be saturated. Audit verify is not a trust anchor against an administrator rewriting stored history. | Bound input and rate limits per actor, avoid sensitive report text in operational logs, and place any accepted checkpoint outside the mutable store. |

## Shared contracts and flags

Phase 0 adds Pydantic contracts and a generated, language-neutral JSON Schema. The front end can consume that artifact in later phases. IDs and recipient references are opaque and scoped. There are no raw statement, credential, or attachment byte fields. Amounts use positive INR paise with debit/credit direction. An import may carry a date without inventing a timestamp. Timestamps require a timezone and serialise in UTC. Evidence has provenance and verification state. Profile and assessment contracts include confidence and missing signals. Risk score is a rule score rather than a probability.

All REKHA_V2 flags default off. Read them at process startup when wiring future features. The master flag plus the individual opt-in are required. Unknown flag values disable the feature. These flags never authorise access, hosted processing, or real transactions. Phase 0 does not wire them into existing routes or UI.

## Development roadmap and file plan

| Phase | Existing paths to extend | New paths proposed | Acceptance |
| --- | --- | --- | --- |
| 0. Baseline and contracts | .gitignore, root and service .dockerignore files, .env.example | DEVELOPMENT_PLAN.md, backend/rekha_engine/{v2_schemas,v2_flags}.py, backend/scripts/export_v2_schemas.py, schemas/rekha-v2.schema.json, backend/tests/test_v2_contracts.py | Baseline recorded. Same API behaviour. Strict contracts validated and generated schema checked. Flags off by default and private files ignored. |
| 1. Private ingestion | frontend/src/App.jsx, SidebarLayout.jsx, package manifest, build config | frontend/src/private/statement adapters, import UI, fixtures generated in tests | Consented local CSV and XLSX, then PDF and OCR where layout permits. Bound CPU, memory and file sizes. Preview with row errors, deletion, and a network test proving no private-data egress. |
| 2. Profiles and hybrid explanation | ProductFlow.jsx, layer1.py and layer2.py integration adapters, without rewriting weight tables | Local profile and cash flow modules, personal risk adapter, downloadable report UI | Amount, frequency, payee familiarity and recurrence from prior data only. Small sample is explicit. No personal signal releases a hold. PDF uses aggregate fields. |
| 3. Multimodal scanner | ProductFlow.jsx and payment_context.py | Local QR, OCR, text and URL evidence adapters | Route each evidence type explicitly. Exact evidence and uncertainty, no arbitrary URL fetch, no external processing. |
| 4. Recovery centre | App.jsx, SidebarLayout.jsx and privacy boundary if storage is approved | Local incident draft, evidence lifecycle and official reporting resources | Clear/delete/export, no automatic filing, synthetic evidence in tests only. |
| 5. Pilot gates | auth.py, main.py, db.py and Alembic, CI, deployment docs | Ownership/revocation migrations as approved, model adapter types, privacy and end-to-end tests | Resolve critical/high gates before personal data leaves the browser. Preserve legacy endpoints. Models disabled until explicitly authorised, trained and independently evaluated. |

### Decisions and constraints

- Reuse React, FastAPI, Pydantic, SQLAlchemy and pytest. No new Phase 0 dependencies or database changes.
- First private pilot is loopback and browser-local, with transitory data and explicit deletion. Do not place statements or exports anywhere under the repo even where ignore rules apply. Source control and Docker exclusions are secondary safeguards.
- Support formats incrementally and reconcile OCR against original rows. No external training datasets, supervised model training, fine-tuning or Isolation Forest. Any Isolation Forest experiment needs separate approval.
- Keep payment execution simulated. Model/provider approval, deployment review, and actual data-handling authorisation are outside Phase 0.

## Verification log

| Check | Result |
| --- | --- |
| Upstream backend, temporary SQLite, demo mode off | 45 passed. One HTTPX TestClient deprecation warning. |
| Upstream frontend npm ci and production build | Passed. npm reported zero vulnerabilities for that install. Vite warned that the main minified bundle exceeded 500 kB. |
| Isolated upstream browser smoke | Edge loaded the Vite app on localhost:5174, obtained a LOW/no-warning payment result from the isolated API on localhost:8767, and created a simulated Lakshman account. |
| Phase 0 backend suite | 49 passed, including four new contract/flag tests. The same deprecation warning remains. |
| Private file exclusions | Git check-ignore matched representative statement, spreadsheet, report, attachment and incident filenames. Docker context exclusions were inspected. Docker builds were not run. |

Regenerate contracts from the repository root with python backend/scripts/export_v2_schemas.py. Run backend tests from backend with python -m pytest -q. Use npm ci and npm run build from frontend. The baseline warnings are unchanged and are not test failures.

## Phase 3C — payment assessment reliability and explainability

### Audit result

See `docs/phase-3c-diagnostic.md` for the root-cause audit. The two consumer flows had different sources of amount history: Lakshman consumed a statement-profile median, while `/api/checks` used previous REKHA checks and a generic ₹2,500 default. A passed check was incorrectly treated as if a payment had completed. Lakshman ignored profile freshness/coverage and several aggregates; message/QR evidence was isolated to the other flow. The layered score is a rule heuristic, not a calibrated probability. The former extreme-amount increment double-counted one observation at an unvalidated 10x cutoff.

### Implemented

- Added aggregate-only, owner-scoped statement context to both customer assessment routes. Only a fresh (`<=30` days), `descriptive` profile with a valid outgoing median is used in the existing amount rule. Missing, limited, stale, disabled, signed-out, and local-only states are reported explicitly.
- Added historical P95 as a separate amount-pattern observation and accessible red customer warning. It does not alter the score or claim a scam. Removed the duplicated `+15` extreme amount rule.
- Prevented REKHA checks from acting as completed bank payments, derived no familiarity from prior checks, and stopped trusting client-supplied median in `/api/checks`.
- Kept direct synthetic watchlist, risky-QR, suspicious-collect, submitted-message, coercion-answer and 72-hour event evidence visible even when an amount score is low. The local message phrase scanner is connected to `/api/checks`; evidence returns matched phrases but not the raw message.
- Validated positive finite amounts, fixed decimal input, and added an additive `amount_minor` migration for exact paise persistence. Existing integer-rupee checks are backfilled to the equivalent paise value; no rows are deleted.
- Bound owner-authenticated Lakshman sessions to a payer UID, checked the owner at read/review/confirm, and required fresh assessment when profile version/state changes before simulated confirmation.
- Added English/Hindi assessment context in Lakshman and updated ProductFlow message/P95 text. Added scenario and API integration tests plus an isolated latency script.

### Verification

| Check | Result |
| --- | --- |
| Full backend suite | 74 passed, 0 failed; one existing Starlette/httpx TestClient deprecation warning. |
| Full frontend suite | 16 passed, 0 failed. |
| Production frontend build | Passed with Vite in 9.82s. Existing PDF worker asset is 1.27 MB; analytics and statement-import page code are separate chunks. |
| Database migration | Local development DB advanced additively from `0002_financial_profiles` to `0003_payment_check_amount_minor (head)`. No rows were deleted. |
| Synthetic `/api/checks` latency | 80 in-process requests, median 22.780 ms, p95 31.801 ms. |
| Synthetic Lakshman review latency | 80 in-process requests, median 16.773 ms, p95 22.244 ms. |
| Diff whitespace check | `git diff --check` passed; Git reported only existing LF-to-CRLF normalization notices. |

Latency command: `python scripts/phase3c_latency.py` from `backend`. It creates a temporary SQLite file and uses fictional payloads. Lakshman samples stay within the simulation's existing 100-review cap. These are local in-process TestClient measurements on this development machine, not hosted-network or production latency.

The detailed before/after scenario table and manual walkthrough are in `docs/phase-3c-assessment.md`. The root-cause and file-level audit are in `docs/phase-3c-diagnostic.md`.

### Remaining constraints

The score remains unvalidated rule logic; a P95 observation is descriptive only. The general check flow cannot exactly match hashed statement recipient names because it does not have a trusted name mapping. Neither payment flow can verify real banks, devices, recipient ownership or UPI status. Lakshman remains a process-local simulation. No real payment was executed and no datasets/models were added.

## Phase 4 — Hybrid assessment architecture and model compatibility gate

Work is isolated on `codex/rekha-2-phase-4-integration`, based on the Phase 3C integration branch. Remote branches were fetched and inspected only. Phase 4 does not merge, rewrite or train on the other developer's ML branch.

The additive `phase4-assessment-v1` contract composes component availability/version, current paise amount, source-labelled evidence, timestamp availability, deduplication quality and optional-model status. It reuses the existing profile, Layer 1/Layer 2, recipient and scam-evidence paths; it changes no scoring weights. A bounded in-process monitor stores aggregate component-state counts and assembly latency only.

The remote main/feature branch includes a tracked XGBoost JSON artifact `fraud_xgb.json` (`paysim_xgb_v1`) and repository-reported PaySim metrics. Its 11 features require PaySim step/type and origin/destination balances that the current UPI/Lakshman review cannot provide. The project environment has no XGBoost or SHAP dependency. The adapter contract therefore reports explicit status and never loads or predicts. It does not fill absent inputs with defaults. No compatible LightGBM artifact was found.

The database remains plaintext SQLite/PostgreSQL at rest. Financial profile/analytics routes already require payer ownership and loopback, so the application still does not support deployed real-customer statements. See `docs/phase-4-hybrid-assessment.md` for the encryption deployment gate, model handoff checklist, scenario coverage, manual walkthrough and privacy limits.

### Phase 4 verification

| Check | Result |
| --- | --- |
| Full backend suite | 89 passed, 0 failed; one existing Starlette/httpx TestClient deprecation warning. |
| Full frontend suite | 16 passed, 0 failed. |
| Production build | Passed in 11.30s; statement and analytics pages remain separate lazy chunks; PDF worker remains 1.27 MB. |
| Migration | Current local head `0003_payment_check_amount_minor`; Phase 4 adds no migration. |
| Compile and whitespace | Python `compileall` passed; `git diff --check` passed with line-ending notices only. |
| Synthetic `/api/checks` | 100 calls; P50 23.780 ms, P95 31.116 ms. |
| Synthetic Lakshman review | 80 calls; P50 16.484 ms, P95 31.211 ms. |
| CPU / memory | 3.2969 process CPU seconds for the run; RSS start 101,277,696 bytes / end 112,766,976 bytes; Python traced peak 4,888,061 bytes. |

Command: `python scripts/phase4_assessment_benchmark.py` from `backend`. It creates a temporary SQLite database and uses fictional requests. RSS is sampled only before/after and Python tracing excludes native allocations. Model inference was requested for compatibility-gate coverage but no model artifact was loaded and no prediction was generated. These results are local in-process measurements, not hosted or production performance.
## Phase 4B — offline research only (completed locally; not pushed)

Created a separate private Kaggle CPU script kernel attached only to the
author-described synthetic CC0 UPI Transactions 2024 dataset. Kaggle account
identity was confirmed as `dhruvbhargava09`; the kernel completed and outputs
were downloaded to an ignored path. No customer statements, profiles,
databases, credentials, or private repository were uploaded.

The dataset contained 250,000 rows and a generated fraud label prevalence of
0.192%. Only amount and transaction type were used; unweighted and balanced
logistic baselines, XGBoost and LightGBM had held-out PR-AUC 0.00197–0.00252 near
the test prevalence of 0.00179 and fixed-threshold false-positive rates of
29.6–40.8%. The dataset does not independently validate fraud labels, so no
candidate was selected or enabled for payment inference. PaySim and other
domain-specific artifacts remain separate/incompatible.

Local artifact integrity and CPU smoke checks succeeded: 28 checksum entries
verified, XGBoost and LightGBM native models loaded on Python 3.14.2, and
fictional input predictions were deterministic. Performance and limitation
details are recorded in `docs/phase-4b-ml-development.md`. Phase 4B made no
changes to payment logic and did not start Phase 4C.

## Phase 4B follow-up / model development handoff

Before model integration, obtain representative, adjudicated, authorized UPI
fraud labels and their documented provenance; define pre-confirmation feature
parity (especially mapping the dataset transaction type to REKHA's PAY/QR and
other types); use a temporally/group-isolated evaluation split; and require a
held-out evaluation showing acceptable precision-recall and customer-impact
tradeoffs. Do not ship the current synthetic benchmark artifacts.

## Phase 4C — model registry and validation gate (completed locally)

Added `ml/registry/model_registry.json` with the four Phase 4B candidates,
actual held-out metrics, dataset snapshot/license metadata, artifact checksums,
and explicit rejected/incompatible status. A model artifact cannot enable
application use: the assessment architecture now requires a complete explicit
validation report covering independent label quality, exact pre-payment
feature compatibility, held-out evaluation, error tradeoffs, CPU stability,
integrity, privacy, and calibration status. The current assessment envelope
still generates no model prediction and does not alter payment scoring.

Added `docs/phase-4c-model-readiness.md` and
`docs/future-upi-data-collection-spec.md` covering rejection reasons, integration
requirements, and an authorized future research/annotation protocol. Tests
cover missing or rejected validation, failed gates, incompatible domains,
missing features, and the no-prediction invariant. Verification: 92 backend
tests, 16 frontend tests, 7 ML workspace checks, production build, and
migration-head check passed. Current branch:
`codex/rekha-2-phase-4c-model-readiness`; no push or main merge.

## Phase 5 — multimodal scam scanner (implemented locally)

Created a lazy `/scanner` page for text/email, screenshots, PDFs/invoices, QR
images, and URLs. Text-based analysis reuses the existing message phrase
checker and adds transparent English/Hindi/Hinglish patterns, entity mentions,
and URL structure parsing without network requests. Browser-side PDF.js,
Tesseract.js, and the existing `html5-qrcode` dependency handle local document,
image, and QR extraction. Extracted text remains editable. Audio transcription
and pretrained scam classification are not implemented; no classifier is
claimed. Tesseract language data is fetched from its configured public CDN on
first use, but customer files stay in browser memory.

Consent-saved evidence stores only allowlisted indicator codes, input kind,
owner, source label and server save time. It is owner-scoped, deletable, and can
be explicitly attached to a payment review as unverified context. It does not
change payment scores or decisions. Added a scanner evidence migration and
made the existing `0003` migration handle a clean database that previously
failed because its assumed `payment_checks` table was not created by `0001` or
`0002`.

The detailed implementation, privacy boundary, feature flags, manual
walkthrough, test results and measured local text-analysis latency are in
`docs/phase-5-multimodal-scanner.md`. Phase 5 is committed on
`codex/rekha-2-phase-5-multimodal-scanner` and PR #14 is open against the Phase
4C branch.

## Phase 6 — emergency fraud recovery centre (implemented locally)

Added `/recovery` with emergency-first 1930 calling/copy and the official
National Cyber Crime Reporting Portal link. Customers can create and manage
owner-scoped incident records in the existing AES-GCM encrypted browser vault,
using customer-entered details, selected Lakshman demo statement items, or
locally selected imported statement entries. Simulated transactions are
labelled, amounts use integer paise, and unknown dates are not filled in.

Incident timelines, a non-sequential recovery checklist, customer-entered bank
and cybercrime references, consent-saved scanner evidence references, evidence
removal, deletion, masked editable reports, local PDF export, and print are
implemented. Private incident text is not added to the unencrypted backend
database. The only new backend endpoint is authenticated `GET
/api/auth/verify` returning UID and role for local vault scoping; no database
migration was required. Emergency assistance stays accessible with the
incident feature disabled. Existing Phase 4B models remain rejected and
unused.

Implementation details, official source links, privacy boundaries, feature
flags, local testing walkthrough, measured timings, test results, and remaining
limitations are recorded in `docs/phase-6-fraud-recovery-centre.md`.
Verification on this branch: backend 104 passed, frontend 26 passed, ML
workspace 7 passed, production build passed. This work is local and is not
pushed; Phase 7 has not started. The unrelated existing
`frontend/src/pages/StatementImport.jsx` edit remains separate.

## Phase 7 — customer experience and dashboard (implemented locally)

Kept the previous animated landing page and its REKHA logo at `/`, adding a
link to the responsive customer overview at `/home`. The overview uses the
same logo asset and calculates statement aggregates locally after vault unlock.
Added a monthly credit/debit chart, clearly separate fictional-demo link and a
Settings and privacy route. Shared navigation exposes Financial Insights,
payment review, scanner, recovery and settings; English/Hindi and light/dark
preferences persist locally. Heavy routes and the dashboard chart are lazy
loaded. Pre-existing statement mapping work was retained; the statement page
also received the shared logo in its header.

Validation completed locally: 104 backend tests, 29 frontend tests, 7 ML
workspace checks, and production build passed. The initial app chunk is
188.28 kB minified / 62.22 kB gzip; the 435.11 kB chart chunk is lazy loaded.
Screens were visually reviewed at 360, 390, 768, 1024 and 1440 CSS pixels.
The landing, dashboard, statement, payment, scanner, recovery, settings, demo,
Guardian, intelligence, investigation, checkout and Lakshman Bank routes were
opened. Known gaps remain: several legacy form strings are English-only,
custom legacy page cards may retain light surfaces under dark theme, the
browser session did not provide screenshot-to-file export, and CPU, heap and
actual network-load latency were not instrumented. See
`docs/phase-7-customer-experience.md` for details and the manual walkthrough.
Phase 7 is on a separate local branch and has not been pushed or merged.
