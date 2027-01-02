# REKHA 2.0 Phase 4B — ML research and Kaggle run

## Scope and safety boundary

Phase 4B builds an isolated public-data research pipeline. It does not modify
payment assessment logic, select a deployable model, enable inference, or
start Phase 4C. The Lakshman Bank flow remains simulated. No real statement,
financial profile, customer record, local database, REKHA source tree, or
credential was uploaded to Kaggle.

## Repository and branch audit

- Work branch: `codex/rekha-2-phase-4b-ml`, based on the local Phase 4 commit
  `e6a6b55 Add Phase 4 hybrid assessment contract`.
- Phase 4 was reverified before this work: 89 backend tests, 16 frontend tests,
  production build, and Alembic head `0003_payment_check_amount_minor` passed.
- Existing `frontend/src/pages/StatementImport.jsx` local changes were present
  before Phase 4B and have not been edited or staged.
- Remote branches were fetched/read for audit only. No branch was merged,
  overwritten, force-pushed, or pushed by this work.
- The old PaySim XGBoost contract needs PaySim-specific fields such as source
  and destination balances and balance changes. Those are not available during
  REKHA payment review. That model remains incompatible and is not loaded.

## Kaggle environment and authorization

- Python: 3.14.2.
- Official Kaggle CLI: 2.2.6, installed in the isolated environment
  `%USERPROFILE%\.codex\venvs\rekha-kaggle`.
- `kaggle auth login` reported an existing login as `dhruvbhargava09`, matching
  `DhruvBhargava09` case-insensitively. No credential was printed. The CLI's
  account-scoped kernel listing returned no existing kernels before the job.
- Kaggle dataset listing and metadata/file metadata requests succeeded. A
  private CPU script kernel submission was accepted; status/log/output are
  polled using `scripts/kaggle-phase4b.ps1`.
- Kernel URL: https://www.kaggle.com/code/dhruvbhargava09/rekha-4b-upi-synthetic-benchmark
- GPU disabled, internet disabled, and only the public UPI dataset attached.
- The Kaggle CLI credentials stay outside the repository. `.gitignore` blocks
  token/config files and generated data/model artifacts.

## Application feature audit

The actual Lakshman review path obtains amount in integer INR paise, a
beneficiary selected from the current simulated account, and the existing
payment type (`PAY`). With profile features enabled, the server can obtain
owner-scoped aggregate profile fields and an exact recipient-name match summary.
Existing Layer 1/Layer 2 checks can evaluate the current payment request and
typed contextual indicators. The detailed contract is
`ml/contracts/rekha-prepayment-features.json`.

The reviewed payment path does not provide destination ownership verification,
live bank balances/authorization, trusted device/location, recipient
demographics, or a guaranteed transaction time. The current application feature
contract does not provide a model-ready matrix. We therefore train no model
with generated identity/device/geography/balance fields or untrusted user text.

| Candidate field | REKHA pre-confirmation availability | UPI experiment | Current inference |
| --- | --- | --- | --- |
| Amount | Yes, INR paise | Dataset amount in INR; explicit conversion documented | Not integrated |
| Payment type | Yes, `PAY` in Lakshman; QR/collect contexts elsewhere | Candidate UPI types may not map one-to-one | Not integrated |
| Recipient history | Optional owner-scoped aggregate | No validated correspondence | Excluded |
| Personal profile | Optional aggregate only | No equivalent historical profile | Excluded |
| Scam/context indicators | Existing typed/local evidence | No independently labelled equivalent | Excluded |
| Device, balances, location, bank outcome | Unavailable | Present/claimed in some datasets | Excluded |

## Dataset discovery

Metadata and file lists were obtained through the authenticated official CLI.
Selection and limitations are in `ml/datasets/README.md`. The first run uses
only `skullagos5246/upi-transactions-2024-dataset` (CC0-1.0 in its Kaggle
metadata, author-described synthetic). Its single CSV is about 29.8 MB and the
dataset was last updated 2025-06-14. The author describes a fraud flag and
generated transaction patterns but does not establish independent fraud-label
adjudication. A numeric version identifier was not returned by the installed
CLI metadata command; the report identifies this snapshot by last-updated date,
source filename, source checksum and fetched file metadata. All model metrics
are labelled synthetic benchmark results.

The `omsshete` dataset has a CC0 metadata tag but an unsupported “real-world”
claim without documented source or adjudication; it is excluded. The `belbino`
dataset author describes a nighttime/high-amount fraud-generation rule and
fields absent from REKHA; excluded from app-oriented training. PaySim is an
African mobile-money simulator, CC-BY-SA-4.0, with fields absent in REKHA. The
ULB dataset is European credit-card data with PCA fields and DbCL-1.0; it is an
auxiliary domain only. IEEE-CIS is an old card-not-present competition; its
files are visible but no competition entry or terms acceptance was performed.

No unrelated data are combined. No public dataset was downloaded into Git.

## Training and evaluation method

The private script kernel audits the attached CSV first. It exports aggregate
schema, counts, class balance, missingness, duplicates, amount distribution,
and optional monthly trends. It only uses amount and transaction type as
candidate pre-payment features. Other columns are explicitly excluded as
unavailable, post-outcome, identity/device/demographic/geographic/balance
features, or possible generator artifacts.

The split is grouped and chronological where trustworthy timestamp values are
present. Otherwise it uses a stable row-fingerprint group split to keep exact
duplicate observations inside one partition. Train/validation/test are 70/15/15
by groups, seed 42107. Preprocessing is fitted within each model on training
data. Models are unweighted and balanced logistic regression, CPU XGBoost, and
CPU LightGBM if installed in the Kaggle runtime. Validation and held-out metrics use a fixed
0.5 threshold; no final test-driven threshold or customer action policy is
chosen. Metrics include precision, recall, F1, PR-AUC, ROC-AUC, false-positive
and false-negative rates, confusion matrix, training time, and batch latency.

No class resampling is applied to validation/test. Native TreeSHAP is computed
for the tree models in raw-margin space over fictional inputs. No causal claim
or customer explanation is made. Calibration is not attempted because the
synthetic labels are unverified and the held-out test positive count is small.
Dataset-level native model files and aggregate reports are research outputs
only, not a live-compatible artifact.

## Actual run results

Kernel v6 completed on Kaggle CPU (about 42 seconds through output rendering in
the captured kernel log). The attached file had 250,000 rows, no
invalid amount/target rows, no exact duplicate rows, and all 250,000 timestamps
parsed across 2024-01-01 through 2024-12-30. The generated class distribution
was 249,520 label-0 and 480 label-1 rows (0.192%). The chronological grouped
split contained 175,000 train, 37,500 validation and 37,500 held-out test rows;
the test split had 67 positive rows. No group crossed a split boundary.

The only candidate input features were amount in INR and transaction type.
Dataset transaction ID, timestamp, merchant category, transaction status,
sender/receiver ages, state, banks, device, network, hour, weekday and weekend
fields were excluded. The feature subset intentionally avoids fields REKHA
does not reliably have before confirmation, plus fields with possible identity,
post-outcome, or synthetic generator leakage.

Held-out results at fixed threshold 0.5 (dataset-specific only):

| Model | Accuracy (secondary) | Precision | Recall | F1 | PR-AUC | ROC-AUC | FPR | FNR | Confusion (TN, FP, FN, TP) | Train seconds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Logistic regression, unweighted baseline | 0.998213 | 0 | 0 | 0 | 0.002237 | 0.530032 | 0 | 1 | 37,433, 0, 67, 0 | 0.4314 |
| Logistic regression, balanced | 0.591947 | 0.002092 | 0.477612 | 0.004165 | 0.001968 | 0.515472 | 0.407849 | 0.522388 | 22,166, 15,267, 35, 32 | 0.5307 |
| XGBoost | 0.703600 | 0.002163 | 0.358209 | 0.004300 | 0.002132 | 0.563196 | 0.295782 | 0.641791 | 26,361, 11,072, 43, 24 | 1.9224 |
| LightGBM | 0.676293 | 0.002309 | 0.417910 | 0.004592 | 0.002520 | 0.569566 | 0.323244 | 0.582090 | 25,333, 12,100, 39, 28 | 1.5403 |

The test class prevalence (and no-skill PR-AUC reference) is about 0.001787.
All PR-AUC values are close to that baseline, and the fixed-threshold false
positive rates for balanced/tree candidates are about 30–41%. These are poor
results. The unweighted baseline predicts no positives at threshold 0.5 (100%
false-negative rate); its high accuracy only reflects the majority class. No
model was selected for application use. The generated label is not independently
verified; these metrics do not represent UPI performance or fraud probability.

Kaggle batch timing was measured over the held-out 37,500 rows: logistic
unweighted 0.0512 s, logistic balanced 0.0341 s, XGBoost 0.1143 s, and LightGBM
0.2258 s in that cloud run. This is not comparable to single-payment laptop
latency.

Native TreeSHAP for XGBoost and LightGBM was calculated using each fitted tree
and the exact training-fitted preprocessing. Outputs are raw-margin
contributions, not causal explanations. Amount had the largest global mean
absolute contribution, followed by transaction-type categories. This only
describes these models on generated labels and does not establish data quality.
Calibration was not attempted because label provenance is unverified and the
held-out split contains only 67 positive rows.

## Artifact verification and local CPU smoke test

The final Kaggle v6 output was downloaded to ignored
`ml/artifacts/upi-benchmark/rekha_ml_outputs/`. Its SHA-256 manifest verifies
28 generated files, including `xgboost_model.json` and `lightgbm_model.txt`.
The model files are 567,811 and 430,749 bytes respectively. No dataset or
customer-level prediction records were exported. Kaggle dependency versions
were Python 3.13.18, NumPy 2.1.3, pandas 2.3.3, scikit-learn 1.6.1,
matplotlib 3.10.0, seaborn 0.13.2, XGBoost 3.4.1 and LightGBM 4.6.0.

On the HP 15s local Python 3.14.2 CPU environment (isolated under the user
profile), 28 artifact checksums verified and all three fictional-input smoke
checks returned finite deterministic outputs. Measured three-row request
latencies over repeated calls (tree-model local inference capped at two CPU
threads):

| Model | Load ms | P50 ms | P95 ms | Artifact bytes |
| --- | ---: | ---: | ---: | ---: |
| Logistic JSON coefficients | 0.117 | 0.0059 | 0.0068 | 20,093 (metrics + preprocessing JSON) |
| XGBoost JSON | 22.328 | 0.7304 | 1.1633 | 567,811 |
| LightGBM text | 8.418 | 0.0343 | 0.0494 | 430,749 |

Process RSS grew by 31,617,024 bytes while loading the local libraries and all
models. Process CPU time was 0.7969 seconds over 0.6050 seconds wall time
(131.7% of one core on average during loading plus repeated smoke calls). These
measurements are this machine/run only. The synthetic model
scores are not payment predictions and were not wired to the application.

Use these commands to repeat the current Kaggle workflow:

```powershell
./scripts/kaggle-phase4b.ps1 -Action Status -Wait
./scripts/kaggle-phase4b.ps1 -Action Logs
./scripts/kaggle-phase4b.ps1 -Action Output
```

The checked-in kernel source is the exact private script submitted for v6. The
ignored `evaluation_metrics.json`, `dataset_manifest.json`, feature and
preprocessing schemas, output plots, and models retain the measured run.

## Artifacts and Phase 4C handoff

Kaggle outputs download to ignored `ml/artifacts/upi-benchmark/`. The report
includes dataset checksum, feature list, dataset license label, preprocessing
description, metrics, and experimental-only compatibility status. Before any
future integration, a reviewer must verify output checksums and schema; the
model-training owner must provide exact artifact/version, feature names/types,
preprocessing parity, train/validation/test protocol, dataset licensing,
held-out metrics, known limitations, and inference example. This Phase 4B
branch leaves model inference disabled and changes no payment decision.

## Reproduction

1. Install the official Kaggle CLI in an isolated Python environment and sign
   into the authorized Kaggle account. Never put its credential file in Git.
2. Review `kernel-metadata.json`: private, CPU-only, internet disabled, and
   only the documented public dataset attached.
3. Submit with `./scripts/kaggle-phase4b.ps1 -Action Submit`.
4. Poll status/logs and retrieve output with the commands above.
5. Run `python -m unittest discover -s ml/tests -v` for workspace checks and
   the backend/frontend suites for application regressions.

The generated EDA charts are in the ignored artifact output folder:
`class_distribution.png`, `amount_by_label.png`,
`amount_boxplot_by_label.png`, `numeric_correlation.png`, `missingness.png`,
and `monthly_label_counts.png`. The trained-model charts are per-model
`*_pr.png`, `*_roc.png`, and `*_confusion.png` files, plus
`*_tree_shap_global.png` for the two tree models.

## Remaining limitations

- A synthetic dataset and its generated target cannot establish real UPI fraud
  accuracy. The dataset's label mechanism is not independently validated.
- Only amount and transaction type are even candidates for direct mapping;
  transaction-type semantics and feature parity must be reviewed before any
  model is compatible.
- No bank/PSP production feed, confirmed customer outcomes, real-time device
  signals, or representative adjudicated UPI labels are available.
- Database-at-rest encryption remains a deployment blocker documented in
  Phase 4; Kaggle work does not address it.
- All benchmark artifacts remain incompatible with live REKHA and payment
  model inference remains disabled.
