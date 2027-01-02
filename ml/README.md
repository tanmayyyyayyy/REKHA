# REKHA ML research workspace

This workspace is separate from the live payment application. Public-dataset
experiments do not change payment decisions. No customer statement, profile,
application database, evidence, credential, or complete repository is sent to
Kaggle.

## Current scope

- `contracts/rekha-prepayment-features.json` lists only fields present before
  simulated payment confirmation and marks fields unavailable to the current
  model contract.
- `datasets/README.md` records the public dataset review and dataset-specific
  limitations. Dataset files are deliberately not stored in Git.
- `kaggle/rekha-4b-upi-benchmark/` is a private Kaggle script-kernel source
  attached to the CC0 UPI Transactions 2024 dataset. It audits the dataset,
  produces EDA, and compares a logistic baseline with XGBoost and LightGBM if
  those libraries are available in Kaggle's CPU image.
- `training/`, `evaluation/`, and `tests/` hold reproducible local utilities
  and checks; they never read application customer data.
- `registry/model_registry.json` records Phase 4B models and checksums. Every
  current candidate is rejected for payment inference. Registry presence is
  not an activation mechanism; the backend validation gate must pass first.
- `requirements.txt` is for an isolated optional research/inference
  environment. The exact Kaggle versions used are saved with each run's
  output metadata.
- Generated data, artifacts, and reports belong outside version control.

## Environment

Kaggle CLI is installed outside this repository at
`%USERPROFILE%\.codex\venvs\rekha-kaggle`. The repository includes
`scripts/kaggle-phase4b.ps1` for safe submission, status, logs, and output
download. It does not print credentials. The CLI login reported the account
`dhruvbhargava09` (case-insensitive match for the requested username).

## Important interpretation

The first candidate is synthetic. Its metrics can measure reproducibility on
that generated dataset only. They cannot establish UPI fraud accuracy or
support customer-facing payment predictions. The current REKHA review contract
does not provide a validated model feature vector, and the older PaySim model
is not compatible. The Phase 4B UPI experiment also remains rejected because
its labels are not independently validated, held-out PR-AUC is close to
prevalence, false-positive rates are high, and exact application feature
parity has not been established. All trained artifacts remain experimental
and inference stays disabled. See `../docs/phase-4c-model-readiness.md` and
`../docs/future-upi-data-collection-spec.md` for the gate and research
requirements.
