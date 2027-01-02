# Evaluation protocol

Report per-dataset precision, recall, F1, PR-AUC, ROC-AUC, false-positive and
false-negative rates, confusion matrix, training duration, and batch inference
duration. Accuracy is secondary because fraud labels are rare. The script
reports validation and untouched held-out metrics at the fixed 0.5 threshold.
No test-set threshold tuning, class resampling, calibration, ensemble, or model
selection is performed. Synthetic scenario tests are not fraud-accuracy
evidence. Compare PR-AUC with the held-out positive-class prevalence.
