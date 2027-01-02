# Preprocessing contract

The Kaggle script uses only the INR amount and transaction-type category from
the attached UPI synthetic dataset. Numeric median imputation, standardization,
and one-hot categories are fitted inside each training pipeline using the
training partition only. The validation and held-out chronological groups are
not resampled or used to fit preprocessing. Unseen categories are represented
as an all-zero one-hot group. Rows with invalid target or amount are reported
and rejected; no target label is imputed.

Exact parameters and transformed feature order are emitted to the ignored
`preprocessing_config.json` and `feature_schema.json` outputs. These public
dataset mappings are not a production REKHA preprocessing contract.
