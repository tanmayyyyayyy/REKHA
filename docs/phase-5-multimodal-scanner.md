# REKHA 2.0 Phase 5 — Multimodal scam scanner

## Status and boundaries

Phase 5 is implemented locally on `codex/rekha-2-phase-5-multimodal-scanner`.
All tests use fictional inputs. No external dataset, paid API, pretrained scam
classifier, transaction fraud model, or actual bank integration is used. The
four rejected Phase 4B models remain rejected and the Phase 4C validation gate
was not changed.

The scanner gives explainable, rule-based observations. It does not determine
that a sender or organization is fraudulent, does not estimate a fraud
probability, and does not initiate or approve a payment. Existing payment
rules still determine the score and simulated review behavior.

## Architecture

```mermaid
flowchart LR
  A[Customer message, URL, image, PDF, or QR image] --> B[Browser-only extraction]
  B --> C[Customer reviews and edits extracted text]
  C -->|Submit extracted text to local app| D[POST /api/scam-scan]
  D --> E[Phrase rules, entity extraction, URL structure parser]
  E --> F[Structured observations with excerpts, uncertainty, and next steps]
  F -->|explicit consent| G[Owner-scoped indicator codes + server save time]
  G --> H[User selects saved evidence for a payment check]
  H --> I[Phase 4 assessment envelope, source marked unverified]
```

Raw image/PDF/QR files are processed in the browser and are not sent to the
backend. Once the customer chooses **Analyze submitted content**, extracted
text is sent to the local REKHA API for deterministic rules. The API does not
log request bodies or store scan text. URL structure parsing never performs a
DNS lookup, HTTP request, redirect, or content download.

## Supported inputs and extraction

| Input | Implementation | Limits and behavior |
| --- | --- | --- |
| Pasted SMS, WhatsApp, email, or payment text | Existing message phrase rules plus Phase 5 local pattern rules | 24,000-character cap. Rules are incomplete and can false-positive. |
| PNG, JPEG, WebP screenshot | Browser Tesseract.js OCR, English + Hindi; user can edit output | 8 MB cap, 24 megapixel cap, downsampled to max 2,200 pixels on the longest edge, 90-second recognition timeout. Browser image decode handles supported orientation metadata. |
| PDF invoice/document | Browser PDF.js embedded text extraction; OCR fallback for pages without text | 8 MB and 10-page cap; scanned-page OCR for up to the first 5 pages; extracted text cap 24,000 characters. Empty/unreadable results are not fabricated. |
| QR image | Existing `html5-qrcode` decoder, reused as a browser file decoder | PNG/JPEG/WebP, 8 MB and 24 megapixel caps. UPI payload fields include payee, merchant, amount, and note when present. No payment starts and destination identity is not verified. Existing camera QR scanning remains on `/check`. |
| URL | Local `urllib.parse` structural inspection | Scheme, host, visible subdomain, port, path/query presence, embedded credentials, literal IP/local host. Unknown domains are not called fraudulent. |
| Audio | Not supported in this build | No offline English/Hindi speech model was validated for this laptop. No microphone or call recording is accessed. |

Tesseract.js runs OCR in the browser; its language data is fetched from the
library's configured public language-data host on first use. The submitted
file/image itself stays in the browser. This build does not self-host or
vendor the language files, so OCR startup requires internet access unless the
browser has cached the data. No external AI inference API is called.

## NLP and evidence

No pretrained NLP scam classifier was selected. The existing text checker and
new English/Hindi/Hinglish patterns are auditable phrase/rule checks, not a
general language understanding system. DistilBERT/IndicBERT encoders were not
presented as classifiers; no new model was trained or fine-tuned. Rules cover
selected credential requests, coercion/threat language, urgency, refund-to-pay
instructions, institution impersonation claims, investment promises,
upfront job/task payments, and support/payment instructions. Coverage is
limited to the defined patterns.

Entity mentions include amounts, UPI-like IDs, phone numbers, email addresses,
URLs, organization names, invoice numbers, payment references, and date
mentions. They are copied from submitted content and remain unverified.
Observations show an excerpt, source, uncertainty, and a recommended next step.

## Consent, ownership, and payment review

`POST /api/scam-evidence`, `GET /api/scam-evidence`, and
`DELETE /api/scam-evidence/{scan_id}` require an authenticated payer/admin and
the scanner feature flag. Saving requires explicit consent and an allowlisted
indicator code. The row stores only scan ID, input kind, indicator codes,
source label, owner ID, and server save time; it stores no source text, file,
excerpts, extracted entities, or account/recipient identifier. Repeating a
save with the same ID is idempotent. List, delete, and payment attachment are
owner-scoped; missing/cross-owner references return 404.

The scanner's **Use in payment check** link carries editable extracted text and
selected saved evidence to the existing `/check` screen. A payment request
must be signed in to attach saved evidence. The backend associates only the
explicitly selected IDs and includes them in the returned evidence and Phase 4
envelope as `customer_saved_scan` with unverified meaning. These metadata-only
observations do not change payment score, allow/warn/hold decision, or
confirmation behavior. If the submitted text independently matches existing
payment message rules, those existing rules continue to behave as before.
Evidence deletion removes the saved metadata row.

## Security and limitations

- Uploads are browser-side, with file type, size, image pixel, PDF page, and
  text length limits. PDF processing uses PDF.js with `isEvalSupported: false`.
- Embedded document instructions are treated only as text; no LLM or tool
  execution consumes them.
- URL input is parsed locally and never fetched, preventing scanner-triggered
  SSRF and remote downloads.
- Scan records contain only codes and save time, but the current SQL database
  does not have encryption at rest. Keep this local/simulated; do not use the
  stored feature with deployed real customer records until storage encryption,
  key management, and approved retention controls are in place.
- No sender authentication, live bank/UPI directory, URL reputation, telecom,
  or recipient identity verification is available. OCR can misread or omit
  text; customers must correct extracted text and verify details independently.
- Email/UPI-like patterns can be ambiguous. An extracted organization name or
  amount does not prove a claim is true.
- The audio transcription flag/feature is not implemented.

## Feature flags and local startup

The feature is off by default. In the backend environment set:

```dotenv
REKHA_V2_ENABLED=true
REKHA_V2_MULTIMODAL_SCANNER=true
```

In `frontend/.env.local` set:

```dotenv
VITE_REKHA_V2_ENABLED=true
VITE_REKHA_V2_MULTIMODAL_SCANNER=true
```

Restart the backend and Vite after changing flags. Apply the new migration with
`python -m alembic upgrade head` from `backend`. Start using the project's
existing backend and frontend commands, then open `http://localhost:5173/scanner`.
Use a REKHA local payer login only to save evidence; do not enter bank
credentials. Direct `/api/scam-scan` analysis is stateless and available only
when the backend scanner flag is enabled.

## Manual walkthrough

1. Enable both feature flags and open `/scanner`.
2. Paste a fictional message with urgency, an OTP request, or a refund payment
   instruction. Read its observed excerpt and stated uncertainty.
3. Enter a URL with a scheme; confirm the report says it was not visited. Try a
   malformed scheme and an unfamiliar domain.
4. Upload a fictional screenshot or invoice, correct the OCR/PDF output, and
   rerun analysis. First-use OCR needs language data from the configured CDN.
5. Upload a test UPI QR image. Compare decoded payee and amount with the
   intended payment; verify that no payment starts.
6. Sign in with a local REKHA payer, check the consent box, and save a finding.
   Inspect the saved list, then delete it.
7. Choose **Use in payment check**, review the prefilled text/amount/payee, and
   run the simulated payment review. Confirm the selected scan observation is
   visibly labeled unverified and the existing score is unchanged.
8. Disable either feature flag and restart. The scanner should show disabled
   state or reject scanner API calls; existing payment flow remains available.

## Verification and performance

Functional fixtures are fictional and do not measure real-world scam accuracy.

| Check | Result |
| --- | --- |
| New scanner backend tests | 9 passed (analysis, entities, QR payload, URL no-fetch, consent, owner isolation, deletion, and payment-envelope attachment). |
| Full backend suite | 102 passed; one existing Starlette/httpx TestClient deprecation warning. |
| Frontend suite | 18 passed, including new upload-validation and invoice-comparison tests. |
| ML workspace suite | 7 passed; Phase 4B artifacts remain rejected. |
| Production build | Passed with Vite in 6.71s. Lazy scanner chunk is 11.59 kB (4.37 kB gzip); existing PDF worker asset remains 1.27 MB. |
| Migration | `0004_scam_scan_evidence` applies from an empty temporary SQLite DB; it is the new head. Existing Phase 4C database is not reset. |

`python scripts/phase5_scanner_benchmark.py` (run from `backend`) measures 120
fictional message-analysis API calls through FastAPI TestClient: P50 11.028 ms,
P95 16.002 ms, process CPU 1.4375 seconds, and Python traced peak 3,947,742
bytes. This includes TestClient/JSON overhead and tracemalloc instrumentation;
it excludes browser OCR, QR image decode, PDF extraction, startup/model
download, and native allocations. Those input-type timings and memory were not
measured in this run.

## Changed implementation files

- `backend/rekha_engine/scam_scanner.py`
- `backend/rekha_engine/db.py`
- `backend/rekha_engine/v2_flags.py`
- `backend/main.py`
- `backend/alembic/versions/0003_payment_check_amount_minor.py` (make the
  previously incomplete fresh-database chain work without disturbing existing
  databases)
- `backend/alembic/versions/0004_scam_scan_evidence.py`
- `backend/tests/test_phase5_scanner.py`
- `backend/tests/test_v2_contracts.py`
- `backend/scripts/phase5_scanner_benchmark.py`
- `frontend/src/App.jsx`
- `frontend/src/components/SidebarLayout.jsx`
- `frontend/src/pages/ScamScanner.jsx`
- `frontend/src/pages/ScamScanner.css`
- `frontend/src/pages/ProductFlow.jsx`
- `.env.example` and `frontend/.env.example`
- `DEVELOPMENT_PLAN.md`
