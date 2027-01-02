"""REKHA 3.12 — Independent Credit Card Fraud (ULB) XGBoost Training Pipeline.

Preserves V1-V28 as anonymised PCA features (never interprets them as raw
business attributes). Splits in ordered `Time` (elapsed seconds) order to avoid
random leakage across nearby events.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, f1_score, precision_score, recall_score, roc_auc_score

from ml_pipeline.calibration_and_drift import compute_calibration_report

FEATURES = ["Time", "Amount"] + [f"V{i}" for i in range(1, 29)]


def train_creditcard(csv_path: str, out_dir: str = "backend/ml_pipeline/models") -> dict[str, Any]:
    df = pd.read_csv(csv_path)
    missing = sorted(set(FEATURES + ["Class"]) - set(df.columns))
    if missing:
        raise ValueError(f"Missing required Credit Card columns: {missing}")

    df = df.drop_duplicates().sort_values("Time").reset_index(drop=True)
    X = df[FEATURES].fillna(0.0).astype(np.float32)
    y = df["Class"].astype(np.int32).to_numpy()

    split = max(1, int(len(df) * 0.8))
    X_train, y_train = X.iloc[:split], y[:split]
    X_test, y_test = X.iloc[split:], y[split:]

    import xgboost as xgb

    pos = int(y_train.sum())
    neg = int(len(y_train) - pos)
    scale_pos_weight = float(neg / max(pos, 1))

    model = xgb.XGBClassifier(
        n_estimators=100,
        max_depth=5,
        learning_rate=0.1,
        scale_pos_weight=scale_pos_weight,
        tree_method="hist",
        random_state=42,
        eval_metric="aucpr",
    )
    model.fit(X_train, y_train)

    probs = model.predict_proba(X_test)[:, 1]
    preds = (probs >= 0.5).astype(np.int32)
    fp = int(((preds == 1) & (y_test == 0)).sum())
    tn = int(((preds == 0) & (y_test == 0)).sum())
    cal = compute_calibration_report([int(v) for v in y_test], [float(p) for p in probs])

    metrics: dict[str, Any] = {
        "model_id": "creditcard_xgb_exp_v1",
        "dataset_id": "creditcard",
        "total_rows": int(len(df)),
        "train_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "precision": round(float(precision_score(y_test, preds, zero_division=0)), 4),
        "recall": round(float(recall_score(y_test, preds, zero_division=0)), 4),
        "f1": round(float(f1_score(y_test, preds, zero_division=0)), 4),
        "fpr": round(float(fp / max(fp + tn, 1)), 6),
        "pr_auc": round(float(average_precision_score(y_test, probs)), 4) if len(set(y_test)) > 1 else None,
        "roc_auc": round(float(roc_auc_score(y_test, probs)), 4) if len(set(y_test)) > 1 else None,
        "brier_score": cal.get("brier_score"),
        "ece": cal.get("ece"),
    }

    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    model.save_model(str(out / "creditcard_xgb_exp.json"))
    (out / "creditcard_metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train experimental Credit Card XGBoost model")
    parser.add_argument("--dataset-csv", required=True)
    parser.add_argument("--out-dir", default="backend/ml_pipeline/models")
    args = parser.parse_args()
    print(json.dumps(train_creditcard(args.dataset_csv, args.out_dir), indent=2))

