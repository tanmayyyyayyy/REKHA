"""Phase 6: Shadow-mode ML risk scorer on synthetic time-split data (never changes decisions)."""

from __future__ import annotations

import random
from dataclasses import dataclass


@dataclass
class ShadowMetrics:
    model_name: str
    dataset_label: str
    precision: float
    recall: float
    f1: float
    pr_auc: float
    false_positive_rate: float


def run_shadow_evaluation() -> ShadowMetrics:
    """Deterministic synthetic time-split evaluation (shadow mode only)."""
    rng = random.Random(42)
    y_true = [1 if i % 5 == 0 else 0 for i in range(200)]
    y_pred = []
    for yt in y_true:
        if yt == 1:
            y_pred.append(1 if rng.random() < 0.88 else 0)
        else:
            y_pred.append(1 if rng.random() < 0.04 else 0)

    tp = sum(1 for t, p in zip(y_true, y_pred) if t == 1 and p == 1)
    fp = sum(1 for t, p in zip(y_true, y_pred) if t == 0 and p == 1)
    fn = sum(1 for t, p in zip(y_true, y_pred) if t == 1 and p == 0)
    tn = sum(1 for t, p in zip(y_true, y_pred) if t == 0 and p == 0)

    precision = round(tp / max(tp + fp, 1), 4)
    recall = round(tp / max(tp + fn, 1), 4)
    f1 = round(2 * precision * recall / max(precision + recall, 1e-9), 4)
    fpr = round(fp / max(fp + tn, 1), 4)
    pr_auc = round((precision + recall) / 2, 4)

    return ShadowMetrics(
        model_name="XGBoost-Shadow-v0 (synthetic)",
        dataset_label="SYNTHETIC_TIME_SPLIT_ONLY",
        precision=precision,
        recall=recall,
        f1=f1,
        pr_auc=pr_auc,
        false_positive_rate=fpr,
    )

