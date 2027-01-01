"""Dedicated PaySim XGBoost + SHAP training pipeline with temporal split."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import xgboost as xgb
from sklearn.metrics import average_precision_score, precision_score, recall_score, roc_auc_score

TX_TYPES = ["PAYMENT", "TRANSFER", "CASH_OUT", "DEBIT", "CASH_IN"]
FEATURES = [
    "step",
    "type_code",
    "amount",
    "oldbalanceOrg",
    "newbalanceOrig",
    "oldbalanceDest",
    "newbalanceDest",
    "orig_balance_delta",
    "dest_balance_delta",
    "orig_drained",
    "is_high_risk_type",
]


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    out = pd.DataFrame()
    out["step"] = df["step"].astype(np.float32)
    out["type_code"] = df["type"].map({t: i for i, t in enumerate(TX_TYPES)}).fillna(-1).astype(np.int32)
    out["amount"] = df["amount"].astype(np.float32)
    out["oldbalanceOrg"] = df["oldbalanceOrg"].astype(np.float32)
    out["newbalanceOrig"] = df["newbalanceOrig"].astype(np.float32)
    out["oldbalanceDest"] = df["oldbalanceDest"].astype(np.float32)
    out["newbalanceDest"] = df["newbalanceDest"].astype(np.float32)
    out["orig_balance_delta"] = (df["oldbalanceOrg"] - df["newbalanceOrig"] - df["amount"]).astype(np.float32)
    out["dest_balance_delta"] = (df["newbalanceDest"] - df["oldbalanceDest"] - df["amount"]).astype(np.float32)
    out["orig_drained"] = ((df["oldbalanceOrg"] > 0) & (df["newbalanceOrig"] == 0)).astype(np.int32)
    out["is_high_risk_type"] = df["type"].isin(["TRANSFER", "CASH_OUT"]).astype(np.int32)
    return out


def train_and_evaluate(csv_path: str, out_dir: str, sample_rows: int | None = None) -> dict[str, Any]:
    df = pd.read_csv(csv_path, nrows=sample_rows) if sample_rows else pd.read_csv(csv_path)
    df = df.sort_values("step").reset_index(drop=True)

    X = engineer_features(df)
    y = df["isFraud"].astype(np.int32).to_numpy()

    # Temporal split (first 80% steps train, last 20% steps test)
    split_step = int(df["step"].quantile(0.8))
    train_mask = (df["step"] <= split_step).to_numpy()
    test_mask = ~train_mask

    X_train, y_train = X.loc[train_mask], y[train_mask]
    X_test, y_test = X.loc[test_mask], y[test_mask]

    pos = int(y_train.sum())
    neg = int(len(y_train) - pos)
    scale_pos_weight = float(neg / max(pos, 1))

    model = xgb.XGBClassifier(
        n_estimators=120,
        max_depth=6,
        learning_rate=0.1,
        subsample=0.8,
        colsample_bytree=0.8,
        scale_pos_weight=scale_pos_weight,
        eval_metric="aucpr",
        tree_method="hist",
        random_state=42,
        n_jobs=-1,
    )
    model.fit(X_train, y_train)

    probs = model.predict_proba(X_test)[:, 1]
    preds = (probs >= 0.5).astype(np.int32)

    fp = int(((preds == 1) & (y_test == 0)).sum())
    tn = int(((preds == 0) & (y_test == 0)).sum())

    metrics: dict[str, Any] = {
        "dataset": f"paysim ({Path(csv_path).name})",
        "total_rows": int(len(df)),
        "train_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "split_step": split_step,
        "train_fraud_count": pos,
        "test_fraud_count": int(y_test.sum()),
        "scale_pos_weight": round(scale_pos_weight, 2),
        "precision": round(float(precision_score(y_test, preds, zero_division=0)), 4),
        "recall": round(float(recall_score(y_test, preds, zero_division=0)), 4),
        "fpr": round(float(fp / max(fp + tn, 1)), 6),
        "pr_auc": round(float(average_precision_score(y_test, probs)), 4),
        "roc_auc": round(float(roc_auc_score(y_test, probs)), 4),
    }

    # Global SHAP feature importance on a deterministic test slice
    shap_importance: dict[str, float] = {}
    try:
        import shap

        sample_X = X_test.iloc[: min(2000, len(X_test))]
        explainer = shap.TreeExplainer(model)
        shap_vals = explainer.shap_values(sample_X)
        mean_abs = np.abs(shap_vals).mean(axis=0)
        shap_importance = {
            feat: round(float(val), 4)
            for feat, val in sorted(zip(FEATURES, mean_abs), key=lambda kv: kv[1], reverse=True)
        }
    except Exception as exc:
        shap_importance = {"error": str(exc)}

    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    model_path = out / "fraud_xgb.json"
    metrics_path = out / "metrics.json"
    model.save_model(str(model_path))

    report = {
        "model": "xgboost",
        "model_path": str(model_path),
        "features": FEATURES,
        "metrics": metrics,
        "shap_mean_abs_importance": shap_importance,
    }
    metrics_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train REKHA XGBoost + SHAP on PaySim")
    parser.add_argument("--dataset-csv", required=True, help="Path to PaySim CSV")
    parser.add_argument("--out-dir", default="backend/ml_pipeline/models", help="Output directory")
    parser.add_argument("--sample-rows", type=int, default=None, help="Optional row cap for quick test")
    args = parser.parse_args()
    print(json.dumps(train_and_evaluate(args.dataset_csv, args.out_dir, args.sample_rows), indent=2))

