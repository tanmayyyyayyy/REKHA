"""REKHA 3.12 — Independent Transaction Fraud Model Registry.

Tracks Model A (PaySim), Model B (Credit Card Fraud), and Model C (IEEE-CIS)
independently without ever combining their feature spaces or automatically
promoting experimental models to production.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any

MODELS_DIR = Path(__file__).parent / "models"

MODEL_REGISTRY: dict[str, dict[str, Any]] = {
    "paysim_xgb_v1": {
        "model_id": "paysim_xgb_v1",
        "model_version": "1.0.0",
        "dataset_id": "paysim",
        "feature_schema": [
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
        ],
        "training_configuration": {"algorithm": "xgboost", "tree_method": "hist", "split": "temporal_80_20_step"},
        "provenance": "Synthetic PaySim mobile-money simulator — NOT real-world UPI accuracy.",
        "artifact_filename": "fraud_xgb.json",
        "default_status": "validated",
    },
    "creditcard_xgb_exp_v1": {
        "model_id": "creditcard_xgb_exp_v1",
        "model_version": "0.1.0-exp",
        "dataset_id": "creditcard",
        "feature_schema": ["Time", "Amount"] + [f"V{i}" for i in range(1, 29)],
        "training_configuration": {"algorithm": "xgboost", "tree_method": "hist", "split": "ordered_time_split"},
        "provenance": "ULB Credit Card Fraud (PCA V1-V28 anonymised features; Time is elapsed seconds).",
        "artifact_filename": "creditcard_xgb_exp.json",
        "default_status": "experimental",
    },
    "ieee_cis_xgb_exp_v1": {
        "model_id": "ieee_cis_xgb_exp_v1",
        "model_version": "0.1.0-exp",
        "dataset_id": "ieee_cis",
        "feature_schema": ["TransactionDT", "TransactionAmt", "ProductCD", "card1", "addr1", "DeviceType"],
        "training_configuration": {"algorithm": "xgboost", "tree_method": "hist", "split": "temporal_TransactionDT"},
        "provenance": "IEEE-CIS Fraud Detection (relative TransactionDT ordering; join identity safely).",
        "artifact_filename": "ieee_cis_xgb_exp.json",
        "default_status": "experimental",
    },
}


def _public_entry(meta: dict[str, Any]) -> dict[str, Any]:
    artifact_exists = (MODELS_DIR / meta["artifact_filename"]).exists()
    status = meta["default_status"] if artifact_exists else "unavailable"
    return {
        "model_id": meta["model_id"],
        "model_version": meta["model_version"],
        "dataset_id": meta["dataset_id"],
        "feature_schema": meta["feature_schema"],
        "training_configuration": meta["training_configuration"],
        "provenance": meta["provenance"],
        "artifact_available": artifact_exists,
        "model_status": status,
    }


def list_models() -> list[dict[str, Any]]:
    return [_public_entry(m) for m in MODEL_REGISTRY.values()]


def get_model(model_id: str) -> dict[str, Any] | None:
    meta = MODEL_REGISTRY.get(model_id.strip())
    return _public_entry(meta) if meta else None

