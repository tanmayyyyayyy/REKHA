# REKHA 2.0 Phase 4C — Model registry and integration readiness

## Decision

Phase 4B's four models remain **experimental and rejected for customer payment
inference**. The synthetic UPI dataset has 480 generated fraud labels in
250,000 rows, but the label-generation and independent adjudication process is
not documented. The 37,500-row held-out test has 67 positive labels and a
0.001787 prevalence. PR-AUC ranges from 0.001968 to 0.002520, close to that
prevalence. At the reported fixed 0.5 threshold, balanced logistic, XGBoost,
and LightGBM false-positive rates are about 40.8%, 29.6%, and 32.3% with
false-negative rates about 52.2%, 64.2%, and 58.2%. The unweighted logistic
baseline finds no positive cases. These results do not support a customer
payment prediction.

No model was selected. No Phase 4B output changes a payment score, warning,
hold, or confirmation. The assessment envelope still returns no model
prediction. Existing rules, contextual observations, and personal financial
comparisons remain separate.

## Registry

`ml/registry/model_registry.json` records model/version, dataset snapshot and
license label, training date, synthetic domain, required features, held-out
metrics, artifact location and SHA-256, validation/compatibility state, and
limitations. It records Logistic Regression unweighted and balanced baselines,
XGBoost, and LightGBM. Every current entry has `validation_status: rejected`,
`compatibility_status: incompatible`, and `application_allowed: false`.

The two native tree artifact checksums match the Phase 4B output checksum
manifest. Logistic results are embedded in the evaluation report, whose
manifest checksum is recorded. Outputs live under the ignored Kaggle artifact
directory and are not included in Git. Registry presence is descriptive only;
it cannot activate inference.

Dataset metadata labels the selected dataset CC0-1.0 and describes it as
synthetic. Re-check upstream dataset terms and provenance before redistribution
or a future run. No dataset files or customer financial records are in the
repository.

## Validation gate and data flow

The versioned Phase 4 envelope represents current payment context, personal
financial context, recipient history, temporal context, scam evidence,
defensive rules, and optional model readiness as separate components. The
optional model component reports status and missing gates. It does not pass a
prediction into the scoring engine.

For a future model to report `ready_compatible`, the integration must supply a
validation report with `status: validated` and explicit passing values for:

- Dataset provenance.
- Independent label quality.
- Exact feature compatibility.
- Pre-payment availability.
- Held-out evaluation.
- False-positive and false-negative review.
- CPU inference stability.
- Artifact integrity.
- Privacy review.
- Calibration status (`calibrated` or `not_applicable_documented`).

The artifact and manifest must also be available, the domain must match, all
inputs must be present, the feature schema must match, inference must be
enabled, and no adapter failure may be reported. A missing report, incomplete
gate, rejected/experimental model, corrupt/unverified artifact, unavailable
input, or incompatible domain fails closed. The API reports `prediction: null`
in this architecture; implementing actual inference requires a separately
reviewed adapter phase.

The current UPI flow remains incompatible with the old PaySim contract. Phase
4B's amount/type experiment also is not integrated: its labels are unverified
and its feature/domain semantics are not validated against customer payments.
The model feature flag therefore cannot override the validation gate.

## Customer-facing status

English and Hindi payment review notes state when there is no validated
compatible model, and that the current review uses available rules/evidence.
They do not describe benchmark scores as fraud probabilities. Existing
personal-profile summaries remain observations about historical behavior, not
fraud evidence by themselves. Existing security indicators remain separately
explained. No risk score or payment action logic was changed in this phase.

## Future research data

Credible personalization requires authorized payment-domain events with
independently reviewed outcomes, reliable event times and provenance,
recipient relationships pseudonymized with owner-scoped keys, relevant
pre-payment financial-history aggregates, supported channel/type semantics,
and—only with separate consent—minimal structured communication annotations.
Missing data must remain missing. Labels must not be derived from REKHA scores,
and “no complaint” must not be treated automatically as confirmed legitimate.
Use temporal and customer/group-isolated holdouts with natural prevalence and
document label delay/selection bias. The full proposed data and annotation
specification is in `docs/future-upi-data-collection-spec.md`.

## Reusable workflow and privacy

Phase 4B's isolated ML workspace remains available: dataset metadata audit,
Kaggle scripts, preprocessing, split fingerprints, training configurations,
evaluation scripts, export/checksum manifests, and local CPU smoke tests. No
training was repeated in Phase 4C. Kaggle credentials, downloaded datasets,
model binaries, local DBs, private statements, and customer profiles remain
ignored/untracked. The artifact loader does not run in the payment app.

The project still has a documented database-at-rest encryption deployment
limitation; this phase does not resolve it. Do not deploy with actual customer
records until approved storage encryption, key management, access control,
retention/deletion, and applicable provider authorization are in place.

## Verification

| Check | Result |
| --- | --- |
| Backend suite | 92 passed; 1 existing Starlette/httpx deprecation warning. |
| Frontend suite | 16 passed. |
| ML workspace checks | 7 passed, including registry rejection state and native artifact checksum verification when artifacts are present. |
| Production build | Passed with Vite; existing large PDF worker and app chunks remain. |
| Migration state | `0003_payment_check_amount_minor` (head); Phase 4C adds no migration. |
| Git/privacy scan | No tracked Kaggle credentials, local database, personal statement, or generated model artifact found. |
| Existing statement-import edit | Preserved; not changed or staged by Phase 4C. |
| Diff check | `git diff --check` passed; only line-ending notices. |

The suite covers artifact-only denial, incomplete validation denial, explicit
fully validated gate behavior, experimental/rejected model denial, unavailable
features, incompatible domain, and the invariant that this envelope never
generates predictions. This phase does not claim real-world model performance
and does not run inference benchmarks because no candidate is approved for
payment inference.

## Branch and handoff

Phase 4B was committed locally as `001998d Add Phase 4B ML research workflow`.
Phase 4C is on `codex/rekha-2-phase-4c-model-readiness`. The pre-existing
`frontend/src/pages/StatementImport.jsx` modification is preserved and remains
uncommitted. No push or merge is part of this phase.

Before a future integration, the model/data owner must provide the evidence
listed in `ml/registry/model_registry.json` and the model-readiness gate above,
with independent labels, compatible pre-payment features, credible held-out
evaluation, calibrated interpretation where supportable, and documented
customer-impact thresholds. Phase 5 multimodal scanning is out of scope.
