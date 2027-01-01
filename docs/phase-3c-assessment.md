# REKHA Phase 3C — payment assessment reliability

## What changed

- Added a common statement-profile assessment context to both `/api/checks` and `/api/lakshman/transfers`. The backend reads the signed-in owner’s aggregate profile only when the local profile/payment-insights feature flags are enabled. It never reads browser-vault transaction rows.
- A profile is used as an amount baseline only when its existing reliability level is `descriptive`, it has a valid outgoing median, and its generation date is no more than 30 days old. Missing, limited, outdated, disabled, signed-out and local-only states are explicit in the response. A previous REKHA check is not treated as proof of a completed bank payment.
- A fresh descriptive statement P95 comparison is returned as `HISTORICAL_P95_AMOUNT`. It appears as a red, accessible history alert, with amount, percentile reference, source, limitation and recommended verification. This observation does not add score points, label a recipient as fraudulent, or change an ALLOW result.
- Removed the second `+15` amount increment introduced by the prior warning work. It duplicated the same amount observation and used an unvalidated 10x cutoff. The existing `>3x median` `+15` remains a documented heuristic when a usable baseline exists; it is not a calibrated probability.
- Direct evidence from the synthetic watchlist, risky QR set, suspicious collect request, and phrase-based submitted-message scanner causes a visible pause warning independently of a LOW numeric band. Familiarity does not suppress those signals. The phrase scanner now shares one local rules helper with `/api/message-check` and includes a few specific investment-scam phrases; it remains keyword-only and can miss rewordings or flag benign context.
- Corrected decimal amount input in ProductFlow and added positive/finite amount checks, including QR amount parameters. Saved checks now preserve paise in an additive nullable column (`amount_minor`) and return the exact value for new rows.
- Lakshman demo sessions bind to the first authenticated REKHA payer (or the payer opening the session). Assessment and confirmation require the same owner; stale/missing auth cannot bypass the saved profile context. A profile version/status change between review and confirmation returns 409 and requires a fresh assessment.
- Added an English/Hindi toggle for Lakshman assessment context, accessible labels and text alongside color. ProductFlow’s existing English/Hindi copy now includes the statement P95 and submitted-message evidence.

## Updated flow

```text
Customer payment details
  -> request validated (positive finite amount; Lakshman uses paise)
  -> authenticated owner-scoped aggregate profile lookup, if enabled and local
       -> current descriptive profile: median may feed the existing heuristic
       -> P95, recipient match, date range, coverage and version remain explainable context
       -> missing/limited/outdated/disabled profile: no personal baseline is substituted
  -> Layer 1 rules + existing Layer 2 72-hour event rules
  -> direct message/QR/watchlist/coercion evidence is kept visible and sourced
  -> backend returns score, evidence, data state, limitations and next action together
  -> customer reviews and confirms/cancels the same simulated payment details
  -> Lakshman confirmation checks session owner, event revision, profile version and verification
```

## Current interpretation of the score

Layer 1 still adds rule points for a suspicious collect request, configured synthetic watchlist destination, newly introduced beneficiary, configured risky QR, unusual amount relative to a supplied median, and caller-provided frequency. Layer 2 still uses unique event types within 72 hours, static weights, diversity bonus, tamper floor and planned-payment adjustment. Fusion still uses the maximum score and its existing joint-signal bonus. Values and cutoffs are engineering rules. No value is a probability, calibrated outcome, measured fraud rate or guarantee.

The generic demo/partner assessment schema still has its documented ₹2,500 default median. Customer-facing `/api/checks` ignores caller-supplied medians and replaces the default with a fresh owner profile median or `None`; Lakshman similarly sets the baseline to `None` when no eligible profile is available. `/api/assess/fused` and partner demo inputs are not authenticated consumer accounts and must not be presented as personalized profile checks.

## Data available and unavailable

| Context | Used in check-before-you-pay | Used in Lakshman transfer review |
| --- | --- | --- |
| Proposed amount and recipient/UPI destination | Yes | Yes |
| Owner-scoped profile median/count | Fresh descriptive profile only | Fresh descriptive profile only |
| Profile P95 and freshness/coverage | Explainable observation and limitations | Explainable observation and limitations |
| Statement recipient count/total/last date | Not matched: this screen has a UPI ID but no trusted mapping to the hashed statement name | Exact local owner-scoped recipient-name match, displayed as history only |
| Submitted message / invoice mismatch | Phrase scan and payment-direction/invoice comparison; raw message is not returned or logged | Not submitted by this screen, reported unavailable |
| QR | Parsed UPI intent/risk list and comparison context | Not submitted by this screen, reported unavailable |
| 72-hour events | Existing server-side demo feed and submitted event inputs | Events created by simulated Lakshman account activity |
| Device, real bank, network, recipient verification | Not available | Not available |

Familiar recipient history is not a proof of identity or safety. No match is not a fraud finding. The browser vault remains the source for raw records; only owner-scoped aggregate profiles are read by the local backend.

## Feature flags

For local testing only, enable these backend flags in the local environment before starting the backend:

```text
REKHA_V2_ENABLED=true
REKHA_V2_STATEMENT_IMPORT=true
REKHA_V2_FINANCIAL_PROFILE=true
REKHA_V2_PAYMENT_INSIGHTS=true
```

Enable the matching frontend flags before building/starting Vite:

```text
VITE_REKHA_V2_ENABLED=true
VITE_REKHA_V2_STATEMENT_IMPORT=true
VITE_REKHA_V2_FINANCIAL_PROFILE=true
VITE_REKHA_V2_PAYMENT_INSIGHTS=true
```

All flags are required for statement-based payment context. When disabled, the legacy simulated payment and direct scam-evidence checks continue, and the response says profile context is disabled/unavailable. Do not put credentials in these variables.

## Verification

The test suite uses fictional transactions, account events, messages and recipients. It checks:

| Scenario | Input | Expected customer result | Actual / status |
| --- | --- | --- | --- |
| Ordinary recurring payment | Amount at or below supplied median, known demo payee | No amount anomaly or fraud label | Verified by unit scenario test |
| Rent / regular high bill | Known payee, amount below 3x reference | Low rule band; amount alone is not a scam finding | Verified by unit scenario test |
| New recipient | Ordinary amount, new recipient | Low-weight unknown-recipient factor only | Verified by unit scenario test |
| Large payment with no profile | High amount, no customer median | No invented customer amount baseline | Verified by API test |
| Fresh profile high amount | Amount >3x median and >P95, descriptive profile | Existing amount rule plus separate P95 observation; score is heuristic | Verified by API test |
| Limited or old profile | Too few records or age >30 days | Do not use as current amount baseline; state why | Verified by profile-context tests |
| Familiar watchlisted destination | Exact demo watchlist match and familiarity false/known | Pause warning remains visible | Verified by API and Lakshman tests |
| Refund/collect deception | Collect/QR message promises money in | Direction mismatch, “don’t pay yet”, verification guidance | Verified by existing and new tests |
| Digital-arrest / investment / fake-support phrases | Submitted text includes configured terms | Submitted-message signal, source label, no raw text in evidence | Verified by API tests |
| Multi-event coercion | FD liquidation + new beneficiary + limit increase within 72h | Existing contextual hold and confirmation denial | Verified by existing Lakshman scenario |
| QR destination mismatch | QR payee differs from invoice UPI ID | Payment direction/invoice mismatch evidence | Verified by `test_payment_context.py` |
| Cross-user session/profile | Another valid REKHA token uses the owner’s session | 403; owner’s profile is not returned | Verified by API test |
| Missing token after owner binding | Direct API review/confirm without owner token | 401; cannot bypass profile-aware review | Verified by API test |
| Profile refresh/delete after review | Profile version or state changes before confirmation | 409 and a fresh review is required | Verified by two API scenarios |
| Decimal payment | ₹12.50 check | Persist and return 1,250 paise / ₹12.50 | Verified by API test |
| Invalid / non-finite amount | Zero or QR `NaN` amount | 422; no assessment/confirmation | Verified by API test |
| Cancelled simulated review | Review only, no confirmation | No simulated debit | Verified in the Lakshman route tests |

The full suite has 74 backend tests and 16 frontend tests passing. The latency script `backend/scripts/phase3c_latency.py` uses a temporary SQLite database and 80 in-process TestClient requests for each endpoint; it does not contact a hosted service or use customer records. Measured locally: `/api/checks` median 22.780 ms / p95 31.801 ms; Lakshman review median 16.773 ms / p95 22.244 ms. These values describe this local process only.

## Manual walkthrough

1. Sign into the local REKHA payer account and create/refresh a statement profile. For amount-baseline scoring, it must be marked descriptive by the existing profile service and be no more than 30 days old.
2. Open Lakshman Bank, select a beneficiary, and enter an amount above the profile P95. The left panel shows a red personal-history alert. Select **Review transfer with REKHA**.
3. On the right, compare the heuristic result, observed factors, saved profile date/range/completeness, recipient history and unavailable inputs. An ALLOW heuristic band can coexist with a P95 observation; that observation is deliberately not a fraud score. Verify the destination and reason yourself.
4. A MEDIUM/WARN result requires the independent-verification checkbox; HIGH/CRITICAL/HOLD cannot confirm. Cancel and check the statement: no debit should appear. Confirm only a fictional transfer to see it in the simulated statement.
5. Change amount or recipient and verify the review is cleared. If the profile is refreshed/deleted after review, the confirm API should return 409 and require another assessment.
6. In ProductFlow, try a fake-refund, digital-arrest or investment phrase in the submitted-message field. Review the source-labelled evidence in English and Hindi. The rule-based message checker is not a general language model and can miss reworded text.

## Limitations and security notes

- No supervised training, external dataset, untrained model or Isolation Forest was added.
- The keyword scanner is incomplete and may false-positive. It is not OCR-backed evidence unless OCR text is copied into the submitted message field.
- Static weights, thresholds, P95 convention and freshness window have not been validated against real outcomes.
- A statement cannot prove a recipient’s current control of a UPI ID. Some statement files omit UPI IDs or stable recipient names.
- Layer 2 does not weigh exact event recency or repeated same-type events; all events are simulated/customer-submitted in this demo.
- No live bank, device, authentication strength, network reputation, payee directory or UPI status is available.
- Lakshman sessions and events remain process-local demo state. The new binding protects this local workflow; it is not a production bank-account authorization system.
- The broader legacy application still has the Phase 0 authentication, local database-at-rest and deployed-service risks noted in `DEVELOPMENT_PLAN.md`. Do not upload private statements to Git or a public demo.
