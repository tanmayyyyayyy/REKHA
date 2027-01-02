# REKHA 2.0 Phase 4 — Hybrid assessment integration

## Scope and branch audit

Phase 4 work is on `codex/rekha-2-phase-4-integration`, based on the pushed Phase 3C commit `42784a9` (`codex/rekha-2-phase-3c`). Remote references were fetched for inspection only. No other developer branch was merged, edited, trained, or force-pushed. The worktree had a pre-existing uncommitted edit in `frontend/src/pages/StatementImport.jsx`; it was preserved and is not part of Phase 4.

The Phase 3C baseline was 74 backend tests and 16 frontend tests passing, with the production frontend build passing. Phase 3C already uses owner-scoped descriptive profile aggregates, Layer 1/Layer 2 rules, source-labelled observations, the simulated Lakshman review/confirm flow, paise persistence and profile-version revalidation. Its amounts and thresholds remain engineering heuristics, not calibrated probabilities.

## Remote ML audit (read-only)

The remote `origin/main` tree at audit time contains `backend/ml_pipeline/models/fraud_xgb.json`, introduced in commit `9657f9e`. The same artifact and pipeline are present on `origin/feat/rekha-2.9-2.11`; that branch additionally contains calibration/drift helpers and a lazy-import fix. The Phase 3C integration branch does not contain the ML pipeline or artifact. These references were inspected but not merged.

| Item | Audit finding |
| --- | --- |
| Artifact | XGBoost JSON, 463,175 bytes, SHA-256 `74a9662e23780afe44a6e011500abbb217c6cf69c9aeb1f61988333597d5c819` on the inspected remote object. |
| Declared version | `paysim_xgb_v1` in `backend/ml_router.py`; there is no separate signed release manifest. |
| Training domain | PaySim synthetic mobile-money transaction rows, listed as `PS_20174392719_1491204439457_log.csv` in the metrics file. |
| Features | 11 fields: step, encoded PaySim type, amount, origin and destination old/new balances, two balance deltas, origin-drained flag and high-risk-type flag. |
| Preprocessing | `train_xgboost_paysim.py:engineer_features`; `predict.py` has a second hand-built vector. The two definitions need an explicit parity test before a model can be approved. |
| Reported evaluation | `metrics.json` reports 6,362,620 rows, 5,113,884 train, 1,248,736 test, temporal step split 355; precision 1.0, recall 0.9995, FPR 0, PR-AUC 1.0 and ROC-AUC 1.0. These are repository-reported PaySim results, not independently reproduced here and not evidence of UPI performance. There is no distinct validation split or calibration report in that artifact metadata. |
| Provenance caveat | The ML tree has no dataset licence/provenance manifest. `paysim_report.json` labels its input `is_synthetic: false` while its note calls the benchmark synthetic. The model developer must reconcile this metadata and provide dataset terms before reuse. |
| Runtime | XGBoost and SHAP are not installed in this Phase 3C Python environment or declared in its `backend/requirements.txt`. No model was loaded. |
| Compatibility | **Incompatible with UPI and Lakshman inputs.** Live requests do not have PaySim `step`, origin/destination account balances or that training-time transaction taxonomy. Filling absent balances or steps with zero/default transaction types would fabricate inputs and is prohibited. The supplied Python predictor currently has such defaults, so it is not called by Phase 4. |
| Calibration / explanation | The predictor uses hard-coded probability bands and optional per-row SHAP. No calibration metadata is present. Global SHAP importance is not a causal reason or a validated UPI explanation. Neither is used in customer decisions. |
| Other models | No LightGBM artifact was found in the inspected remote tree. |

The remote metrics include excellent PaySim test numbers, but no real Indian UPI validation, representative held-out UPI labels, licence manifest, or calibration was found. Phase 4 makes no accuracy claim from them.

## Architecture

```mermaid
flowchart TD
  A[Payment review input] --> B[Validate current amount and transaction type]
  B --> C[Owner-scoped profile context]
  B --> D[Recipient history if exact match is available]
  B --> E[Existing Layer 1 payment rules]
  B --> F[Existing Layer 2 72-hour events]
  B --> G[Submitted message / QR / user evidence]
  C --> H[Versioned Phase 4 envelope]
  D --> H
  E --> H
  F --> H
  G --> H
  I[Optional model compatibility gate] --> H
  H --> J[Explain evidence, source, freshness, missing inputs]
  J --> K[Lakshman simulated review / confirm / cancel]
```

The new `backend/rekha_engine/assessment_architecture.py` composes an additive `phase4-assessment-v1` envelope. It records the exact assessment ID, current amount in paise, transaction domain, component status/version, source-labelled and minimized evidence, timestamp availability, deduplication counts, model status and the existing score interpretation. It does **not** calculate risk points or produce a prediction. Existing profile, payment, temporal and scam modules remain the source of those observations.

Duplicate evidence is collapsed only when a source supplies a stable observation ID. Without one, separate observations are retained rather than risking removal of distinct events. Missing timestamps remain missing; an offset-free timestamp is not silently assigned a timezone. Raw message text, narration, recipient IDs and model input vectors are not copied into the envelope.

`AssessmentMonitor` holds only bounded in-process aggregate component-state counts and assembly latency samples. It keeps no assessment IDs, recipient identifiers, transaction amounts, messages or profile data. It is not durable drift monitoring or a production telemetry service.

### Optional model contract

`PAYSIM_XGB_CONTRACT` documents model version, XGBoost JSON format, the 11-feature schema, training domain and preprocessing reference. `model_readiness()` can return `disabled`, `unavailable`, `incompatible`, `insufficient_input`, `inference_failure`, or `ready_compatible`. It never loads an artifact or executes inference. The live UPI/Lakshman envelope returns `incompatible` when the optional model flag is enabled and `prediction: null`. No model state is treated as evidence that a payment is safe.

## Inputs and limits

| Component | Available evidence | Unavailable or limited information |
| --- | --- | --- |
| Current payment | Amount, transaction type and the same assessment/review ID. Lakshman confirmation checks its saved amount and account revision. | No live bank authorisation or independent recipient ownership proof. |
| Personal financial context | Fresh descriptive profile median, mean, P95, coverage, date range, completeness and version where the authenticated owner has a local profile. | It is historical statement data, not current balance or a declaration that prior payments were legitimate. Only existing P3C amount rules use it; Phase 4 adds no weights. |
| Recipient history | Existing exact owner-scoped keyed-name match in Lakshman, with count/total/last date. | `/api/checks` has no trusted UPI-to-statement-name mapping. No match is not fraud evidence. Familiarity does not prove safety. |
| Temporal context | Existing unique event-type Layer 2 rules inside the strict 72-hour window. Lakshman events are simulated; submitted event ages are not independent verification. | Engine summaries do not preserve a trusted event timestamp or link every event to a payment recipient. Events at or beyond 72 hours are excluded by existing rules. |
| Scam evidence | Current check can consume customer message, payment direction/invoice comparison, QR payment URI, user safety answers and existing synthetic/community indicators. | Keyword checks are incomplete; community graph is synthetic. Lakshman does not automatically ingest messages or scans from another screen. |
| Optional model | Compatibility contract and explicit status only. | No model prediction or SHAP is run. The inspected PaySim model cannot consume live UPI inputs safely. |

## Scenario coverage matrix

The table describes implemented evidence and its boundary. It does not claim complete fraud-category detection.

| Scenario | Available signal / regression coverage | Customer explanation and limitation |
| --- | --- | --- |
| Unauthorized payment concern | Customer reports unknown call, secrecy or screen sharing; existing check path can pause. | Self-report only; no bank authorisation or device telemetry. |
| Account takeover | No reliable direct account-takeover signal in the Phase 3C line. | Not detected from the available inputs; session/device/network identity is unavailable. |
| Digital arrest / coercion | Existing Layer 2 event sequence and local message phrases such as “digital arrest”/“police case”; covered by existing and Phase 3C tests. | A message phrase or account event is an indicator, not verified coercion. Reworded messages can be missed. |
| Fake UPI refund / collect | Collect direction rules and “approve/scan to receive refund” comparison; covered by `test_payment_context.py`, `test_rekha.py` and Phase 3C tests. | Explains that collect debits the payer. QR imagery itself is not OCR-scanned here. |
| QR inconsistency | UPI URI parsing, configured risky URI and invoice/UPI destination mismatch; regression tests exist. | Only parsed URI and supplied comparison fields are checked; no live issuer or payee-directory confirmation. |
| Investment solicitation | Configured phrases such as “guaranteed returns” and “double your money”; Phase 3C scanner test. | Keyword-only, no investment identity or offer verification. |
| Fake jobs / task scams | No dedicated job/task classifier or verified job source. | Unsupported beyond any generic phrase already submitted; do not claim detection. |
| Phishing message | Limited local phrases for KYC/OTP and payment wording. | No full email analysis, URL reputation lookup or sender authentication. |
| Romance scam | No relationship or conversation-history features. | Unsupported; no relationship inference is made. |
| Fake bank communication | Some message phrases may match; no bank-brand or sender-domain verification. | A phrase match is not proof of bank impersonation. |
| Fake customer support | OTP/screen-sharing phrases can trigger a local warning. | Caller identity is not verified; no telecom or bank directory signal. |
| Merchant impersonation | Supplied invoice payee vs current UPI ID mismatch. | No signed merchant identity, acquiring-bank registry or live UPI ownership validation. |
| Recurring-payment dispute | Descriptive recurring patterns in the existing profile. | No mandate status, dispute outcome, cancellation record or payment-provider reversal data. |
| Suspicious payment instructions | Direction mismatch, local phrases, configured watchlists and customer-reported coercion. | Rules can miss unfamiliar wording and can produce false positives; not an NLP model. |
| Possible mule relationship | Existing synthetic graph only in the separate remote main line. | No trustworthy customer-specific cross-account graph is available in this integration branch. No mule claim is made. |
| Legitimate recurring/high-value/rent/large purchase | P3C financial comparison and existing simulated account history; Phase 3/4 regressions cover ordinary rent, new recipient and amount baselines. | A high or recurring amount is not fraud by itself. P95 is descriptive, and existing thresholds remain heuristic. |
| Missing/stale profile, model input, or model failure | Phase 3C and Phase 4 tests cover missing/stale/limited profile, wrong owner, missing model features, disabled model, artifact unavailability/incompatibility and inference-failure status. | Missing information is stated; no fallback values or model prediction are fabricated. |

## Before / after evaluation

| Configuration | Inputs used | Result in identical fictional scenarios |
| --- | --- | --- |
| A. Existing engine | Layer 1 rules + unique event types in Layer 2. | Existing heuristic score and configured contextual warnings. No calibration claim. |
| B. Phase 3 | A + authenticated fresh profile context and customer explanations from Phase 3C. | Existing amount rule may use the eligible median; P95 is a separate descriptive observation; direct warnings remain visible. |
| C. Phase 4 | B + component availability/provenance envelope + optional model compatibility gate. | **Same score and payment decision as B.** Added reproducibility/status details; PaySim model reports incompatible for UPI/Lakshman, prediction stays null. |

Functional test fixtures are synthetic and verify application behavior only. They do not estimate precision, recall, PR-AUC, ROC-AUC, loss prevented or real-world customer savings. No labeled UPI evaluation set was provided, so no held-out model evaluation was run.

## Security and privacy review

- Profile and analytics APIs require authenticated payer ownership and loopback connections; raw rows remain in the encrypted browser vault and the Phase 3 profile stores aggregates plus owner-keyed recipient references.
- The envelope only receives profile summaries and current assessment evidence. It filters arbitrary message text, narration, UPI IDs and feature vectors. Current existing payment-check persistence still stores its payee identifier and numeric fields in the local application DB.
- Lakshman review/confirmation remains a local simulation with owner checks, a saved amount and account-revision validation. Repeated confirmation of an already confirmed review returns the current account snapshot; no real payment route exists.
- The app database uses SQLite/PostgreSQL without application-level at-rest encryption. Local-only endpoints are a boundary, not encryption. Do not use this build with deployed real customer records. Before a hosted pilot, require managed encrypted storage or a vetted encrypted database/volume, TLS, strict file/backup ACLs and rotation/retention controls; keep the financial-profile feature blocked until those controls and key management are deployed and reviewed. Windows BitLocker and user-only ACLs help protect a local laptop but do not replace application/database encryption.
- The model path does not deserialize pickle/joblib or load the remote XGBoost JSON. No model artifact, dataset, secret or personal statement was added to this branch.
- P3C has a local fallback auth signing secret, and `/api/checks` can be called without an account (without profile access). These are demo-only constraints. Deployment must use a required random server secret and reviewed authentication/rate limits. The simulated Lakshman review cap is not a general API rate limiter.

## Flags and local run

Phase 4 defaults off. The UI only presents its model-status note when its frontend flag is true. For local development, keep the existing Phase 3 profile flags as needed, and set:

```text
REKHA_V2_ENABLED=true
REKHA_V2_HYBRID_ASSESSMENT=true
REKHA_V2_MODEL_INFERENCE=false
VITE_REKHA_V2_HYBRID_ASSESSMENT=true
```

`REKHA_V2_MODEL_INFERENCE` remains false for normal local review. Turning it on exercises the compatibility gate only; the current code still never loads or predicts. Restart both services after changing environment flags. Start the backend from `backend` with `python -m uvicorn main:app --host 127.0.0.1 --port 8000`, and start Vite from `frontend` with `npm run dev -- --host 127.0.0.1 --port 5174`. The app is at `http://127.0.0.1:5174/lakshman`; API docs are at `http://127.0.0.1:8000/docs`.

## Manual walkthrough

1. Start the local backend and frontend with the flags above and existing Phase 3 profile flags if testing personal history. Use fictional data only.
2. Open Lakshman and start a fresh demo account. Review a typical transfer and an amount above a saved profile P95. Verify the normal score/confirmation behavior remains Phase 3C and that the model note says no compatible model was used.
3. Add a demo beneficiary and perform a simulated FD liquidation or limit change, then review a transfer. Inspect `assessment_context.hybrid_assessment` in the local API response: each component has a state/version; the model status is `incompatible`; `prediction` is null.
4. Cancel one review and verify the savings statement did not change. Confirm an allowed fictional payment and verify the amount matches the exact reviewed paise value.
5. In Check Before You Pay, compare a normal payment, collect/refund wording, a QR/invoice mismatch, and a user-reported coercion message. Check source and availability fields; do not interpret an empty signal list as a safety guarantee.
6. Disable `REKHA_V2_HYBRID_ASSESSMENT`, restart the backend and verify the Phase 3C response/decision still works without the extra envelope. Keep model inference disabled unless testing the explicit incompatibility state.

## Verification and limitations

- Backend suite: 89 passed, 0 failed, one existing Starlette/httpx TestClient deprecation warning.
- Frontend suite: 16 passed, 0 failed.
- Production build: passed in 11.30s. Analytics and statement pages remain split into lazy page chunks; the PDF worker remains the largest static asset at 1.27 MB.
- Migration verification: `0003_payment_check_amount_minor (head)`. Phase 4 adds no schema migration.
- `python -m compileall -q main.py rekha_engine tests`: passed.
- `git diff --check`: passed apart from Git's line-ending normalization notices.
- Synthetic route benchmark: 100 `/api/checks` calls, P50 23.780 ms / P95 31.116 ms; 80 Lakshman review calls, P50 16.484 ms / P95 31.211 ms. Process CPU time across the run was 3.2969 s. Process RSS sampled at 101,277,696 bytes before and 112,766,976 bytes after; Python traced peak allocation was 4,888,061 bytes. RSS is only sampled at start/end and traced allocation excludes native allocations. These are local in-process measurements, not service/production performance.

- Run full tests from `backend`: `python -m pytest -q`.
- Run frontend tests/build from `frontend`: `npm test -- --run` and `npm run build`.
- Verify migration state from `backend`: `python -m alembic current` (Phase 3C head is `0003_payment_check_amount_minor`; Phase 4 adds no migration).
- Synthetic performance script: from `backend`, `python scripts/phase4_assessment_benchmark.py`. It uses a temporary SQLite DB, 100 `/api/checks` calls and 80 Lakshman reviews; it reports P50/P95 latency, process CPU time, start/end RSS when `psutil` is already installed, and Python traced peak memory. It adds no dependency and never loads a model.

No bank/device/telecom authentication evidence, validated UPI model, customer-specific mule graph, OCR, full-message classifier, real-world calibrated output, or encrypted database-at-rest deployment is delivered by this phase. No Phase 5 multimodal service was added.

## Model-training developer handoff

Before model integration, provide a reviewed manifest and handoff with:

1. Model artifact, immutable version, SHA-256, format and trusted origin.
2. Training code commit and exact preprocessing function/version; parity test against inference features.
3. Required feature names/types, domain, units, null policy and inference example. No default values for absent payment fields.
4. Dataset source, licence/terms, synthetic-vs-real provenance, split IDs and leakage review.
5. Train/validation/test methodology and held-out metrics by domain: precision, recall, F1, PR-AUC, ROC-AUC where meaningful, false-positive/negative rates, confusion matrix and calibration.
6. Known limitations, class prevalence, threshold selection, calibration evidence and SHAP support with the exact artifact.
7. CPU/runtime/memory measurements and compatible dependency constraints.

The other developer should coordinate before integrating into `backend/main.py`, `backend/rekha_engine/v2_flags.py`, `frontend/src/pages/ProductFlow.jsx`, or `frontend/src/pages/LakshmanBank.jsx`, which are also touched by this Phase 4 integration. Their `backend/ml_pipeline/*`, `backend/ml_router.py`, `frontend/src/components/MlIntelligencePanel.jsx` and related training/evaluation files were not changed.
