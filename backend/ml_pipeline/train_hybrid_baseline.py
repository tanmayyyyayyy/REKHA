"""Reproducible synthetic India-UPI benchmark: Transaction-Only vs 72h Contextual vs Hybrid ML."""
from __future__ import annotations

import argparse
import csv
import json
import math
import random
from pathlib import Path
from typing import Any


def generate_synthetic_upi_dataset(n: int = 1000, seed: int = 42) -> list[dict[str, Any]]:
    rng = random.Random(seed)
    rows: list[dict[str, Any]] = []
    for _ in range(n):
        is_fraud = rng.random() < 0.12
        median = rng.uniform(400, 2500)
        if is_fraud:
            amount = median * rng.uniform(4.0, 25.0)
            ctx_count = rng.choice([2, 3, 3, 4])
            new_payee = 1
            intent_score = rng.uniform(0.55, 1.0)
            distinct_reports = rng.choice([0, 1, 2, 3, 5])
        else:
            amount = median * rng.uniform(0.2, 2.8)
            ctx_count = rng.choice([0, 0, 0, 1])
            new_payee = 1 if rng.random() < 0.25 else 0
            intent_score = rng.uniform(0.0, 0.25)
            distinct_reports = 0 if rng.random() < 0.95 else 1
        rows.append({
            "amount_ratio": round(amount / median, 3),
            "ctx_count": ctx_count,
            "new_payee": new_payee,
            "intent_score": round(intent_score, 3),
            "distinct_reports": distinct_reports,
            "label": 1 if is_fraud else 0,
        })
    return rows


def _metrics(y_true: list[int], y_pred: list[int]) -> dict[str, float]:
    tp = sum(1 for a, b in zip(y_true, y_pred) if a == 1 and b == 1)
    fp = sum(1 for a, b in zip(y_true, y_pred) if a == 0 and b == 1)
    fn = sum(1 for a, b in zip(y_true, y_pred) if a == 1 and b == 0)
    tn = sum(1 for a, b in zip(y_true, y_pred) if a == 0 and b == 0)
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    fpr = fp / (fp + tn) if (fp + tn) else 0.0
    return {
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "fpr": round(fpr, 4),
    }


def load_external_csv_dataset(csv_path: str) -> list[dict[str, Any]]:
    """Load an optional licensed PaySim / IEEE-CIS / India-UPI CSV into the benchmark schema."""
    rows: list[dict[str, Any]] = []
    with open(csv_path, newline="", encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        for raw in reader:
            label = int(float(raw.get("label") or raw.get("isFraud") or 0))
            amount_ratio = float(raw.get("amount_ratio") or raw.get("amount") or 1.0)
            ctx_count = int(float(raw.get("ctx_count") or 0))
            new_payee = int(float(raw.get("new_payee") or 0))
            intent_score = float(raw.get("intent_score") or 0.0)
            distinct_reports = int(float(raw.get("distinct_reports") or 0))
            rows.append({
                "amount_ratio": round(amount_ratio, 3),
                "ctx_count": ctx_count,
                "new_payee": new_payee,
                "intent_score": round(intent_score, 3),
                "distinct_reports": distinct_reports,
                "label": 1 if label > 0 else 0,
            })
    return rows


def run_benchmark(n: int = 1000, seed: int = 42, csv_path: str | None = None) -> dict[str, Any]:
    if csv_path:
        data = load_external_csv_dataset(csv_path)
        dataset_name = f"external_csv ({Path(csv_path).name}, n={len(data)})"
        is_synthetic = False
    else:
        data = generate_synthetic_upi_dataset(n=n, seed=seed)
        dataset_name = f"synthetic_india_upi_v1 (n={n}, seed={seed})"
        is_synthetic = True
    y_true = [r["label"] for r in data]

    tx_only = [1 if r["amount_ratio"] >= 4.0 else 0 for r in data]
    contextual = [1 if (r["ctx_count"] >= 2 or r["amount_ratio"] >= 6.0) else 0 for r in data]
    hybrid = [
        1 if (
            r["ctx_count"] >= 3
            or r["intent_score"] >= 0.55
            or r["distinct_reports"] >= 2
            or (r["amount_ratio"] >= 4.0 and r["new_payee"] == 1)
        ) else 0
        for r in data
    ]

    result: dict[str, Any] = {
        "dataset": dataset_name,
        "is_synthetic": is_synthetic,
        "models": {
            "transaction_only": _metrics(y_true, tx_only),
            "contextual_72h": _metrics(y_true, contextual),
            "hybrid_v2": _metrics(y_true, hybrid),
        },
        "note": "Synthetic benchmark for rapid prototyping. Replace with licensed PaySim / IEEE-CIS / India-specific evaluation set before production.",
    }

    # Optional scikit-learn IsolationForest & LogisticRegression when installed
    try:
        from sklearn.ensemble import IsolationForest
        from sklearn.linear_model import LogisticRegression
        from sklearn.metrics import average_precision_score

        X = [[r["amount_ratio"], r["ctx_count"], r["new_payee"], r["intent_score"], r["distinct_reports"]] for r in data]
        split = int(len(X) * 0.7)
        X_tr, X_te = X[:split], X[split:]
        y_tr, y_te = y_true[:split], y_true[split:]

        clf = LogisticRegression(max_iter=500).fit(X_tr, y_tr)
        probs = [float(p[1]) for p in clf.predict_proba(X_te)]
        preds = [1 if p >= 0.5 else 0 for p in probs]
        iso = IsolationForest(contamination=0.12, random_state=seed).fit(X_tr)
        iso_preds = [1 if p == -1 else 0 for p in iso.predict(X_te)]

        result["sklearn"] = {
            "logistic_regression": {**_metrics(y_te, preds), "pr_auc": round(float(average_precision_score(y_te, probs)), 4)},
            "isolation_forest": _metrics(y_te, iso_preds),
        }
    except ImportError:
        result["sklearn"] = None

    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="REKHA 2.0 Hybrid Fraud Benchmark")
    parser.add_argument("--n", type=int, default=1000, help="Synthetic sample count")
    parser.add_argument("--seed", type=int, default=42, help="Random seed")
    parser.add_argument("--dataset-csv", type=str, default=None, help="Optional PaySim / IEEE-CIS CSV path")
    parser.add_argument("--out", type=str, default=None, help="Optional JSON report output path")
    args = parser.parse_args()
    report = run_benchmark(n=args.n, seed=args.seed, csv_path=args.dataset_csv)
    payload = json.dumps(report, indent=2)
    if args.out:
        Path(args.out).write_text(payload, encoding="utf-8")
    print(payload)

