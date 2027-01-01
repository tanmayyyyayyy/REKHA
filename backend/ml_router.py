"""REKHA 2.1 ML & Unified Intelligence FastAPI routes."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from fastapi import APIRouter

from intelligence_engine import aggregate_intelligence
from ml_pipeline.predict import DEFAULT_MODEL_PATH, predict_transaction

router = APIRouter(tags=["rekha-intelligence"])
METRICS_PATH = DEFAULT_MODEL_PATH.parent / "metrics.json"


@router.get("/api/v1/ml/model/status")
def ml_model_status() -> dict[str, Any]:
    return {
        "model_loaded": DEFAULT_MODEL_PATH.exists(),
        "model_path": str(DEFAULT_MODEL_PATH.name),
        "metrics_available": METRICS_PATH.exists(),
        "benchmark_note": "Trained on synthetic PaySim benchmark — not real-world UPI fraud accuracy.",
    }


@router.get("/api/v1/ml/model/metrics")
def ml_model_metrics() -> dict[str, Any]:
    if not METRICS_PATH.exists():
        return {"available": False, "metrics": None}
    return {"available": True, **json.loads(METRICS_PATH.read_text(encoding="utf-8"))}


@router.post("/api/v1/ml/predict")
def ml_predict(payload: dict[str, Any]) -> dict[str, Any]:
    return predict_transaction(payload)


@router.post("/api/v1/intelligence/assess")
def intelligence_assess(payload: dict[str, Any]) -> dict[str, Any]:
    return aggregate_intelligence(payload)

