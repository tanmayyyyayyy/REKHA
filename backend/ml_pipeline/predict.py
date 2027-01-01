"""Live XGBoost inference with per-transaction SHAP explanations."""
from __future__ import annotations

from pathlib import Path
from typing import Any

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
TX_TYPES = {"PAYMENT": 0, "TRANSFER": 1, "CASH_OUT": 2, "DEBIT": 3, "CASH_IN": 4}
DEFAULT_MODEL_PATH = Path(__file__).parent / "models" / "fraud_xgb.json"

_MODEL: Any = None
_EXPLAINER: Any = None


def _load_model(model_path: Path = DEFAULT_MODEL_PATH) -> tuple[Any, Any]:
    global _MODEL, _EXPLAINER
    if _MODEL is not None:
        return _MODEL, _EXPLAINER
    if not model_path.exists():
        return None, None
    try:
        import xgboost as xgb
    except ImportError:
        return None, None

    model = xgb.XGBClassifier()
    model.load_model(str(model_path))
    _MODEL = model
    try:
        import shap

        _EXPLAINER = shap.TreeExplainer(model)
    except Exception:
        _EXPLAINER = None
    return _MODEL, _EXPLAINER


def _to_feature_vector(tx: dict[str, Any]) -> Any:
    import numpy as np

    tx_type = str(tx.get("type") or "TRANSFER").upper()
    amount = float(tx.get("amount") or 0.0)
    old_org = float(tx.get("oldbalanceOrg") or 0.0)
    new_org = float(tx.get("newbalanceOrig") or 0.0)
    old_dst = float(tx.get("oldbalanceDest") or 0.0)
    new_dst = float(tx.get("newbalanceDest") or 0.0)
    return np.array(
        [[
            float(tx.get("step") or 1.0),
            float(TX_TYPES.get(tx_type, -1)),
            amount,
            old_org,
            new_org,
            old_dst,
            new_dst,
            old_org - new_org - amount,
            new_dst - old_dst - amount,
            1.0 if (old_org > 0 and new_org == 0) else 0.0,
            1.0 if tx_type in {"TRANSFER", "CASH_OUT"} else 0.0,
        ]],
        dtype=np.float32,
    )


def predict_transaction(tx: dict[str, Any], top_k: int = 5) -> dict[str, Any]:
    """Predict fraud probability and per-transaction SHAP explanations."""
    model, explainer = _load_model()
    tx_id = str(tx.get("transaction_id") or "TXN_UNKNOWN")
    if model is None:
        return {
            "transaction_id": tx_id,
            "model_loaded": False,
            "fraud_probability": None,
            "risk_level": "UNKNOWN",
            "explanations": [],
            "benchmark_note": "Synthetic PaySim benchmark model not found.",
        }

    X = _to_feature_vector(tx)
    prob = float(model.predict_proba(X)[0, 1])

    if prob >= 0.85:
        risk_level = "CRITICAL"
    elif prob >= 0.55:
        risk_level = "HIGH"
    elif prob >= 0.25:
        risk_level = "MEDIUM"
    else:
        risk_level = "LOW"

    explanations: list[dict[str, Any]] = []
    if explainer is not None:
        vals = explainer.shap_values(X)[0]
        ranked = sorted(zip(FEATURES, vals), key=lambda kv: abs(float(kv[1])), reverse=True)[:top_k]
        for feat, val in ranked:
            v = float(val)
            av = abs(v)
            impact = "high" if av >= 1.5 else "medium" if av >= 0.5 else "low"
            explanations.append({"feature": feat, "shap_value": round(v, 4), "impact": impact})

    return {
        "transaction_id": tx_id,
        "model_loaded": True,
        "model_type": "xgboost",
        "fraud_probability": round(prob, 4),
        "risk_level": risk_level,
        "explanations": explanations,
        "benchmark_note": "Trained on synthetic PaySim benchmark — not real-world UPI fraud accuracy.",
    }

