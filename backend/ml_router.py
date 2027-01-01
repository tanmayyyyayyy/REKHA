"""REKHA 2.1 ML & Unified Intelligence FastAPI routes."""
from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException

from intelligence_engine import aggregate_intelligence
from investigation_store import get_investigation, list_investigations, save_investigation
from ml_pipeline.neo4j_adapter import FraudGraphAdapter
from ml_pipeline.predict import DEFAULT_MODEL_PATH, predict_transaction

router = APIRouter(tags=["rekha-intelligence"])
METRICS_PATH = DEFAULT_MODEL_PATH.parent / "metrics.json"
_GRAPH = FraudGraphAdapter()
_MONITOR: dict[str, Any] = {
    "model_version": "paysim_xgb_v1",
    "prediction_count": 0,
    "total_latency_ms": 0.0,
    "risk_distribution": {"LOW": 0, "MEDIUM": 0, "HIGH": 0, "CRITICAL": 0, "UNKNOWN": 0},
}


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
    t0 = time.perf_counter()
    res = predict_transaction(payload)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    _MONITOR["prediction_count"] += 1
    _MONITOR["total_latency_ms"] += elapsed_ms
    level = res.get("risk_level", "UNKNOWN")
    _MONITOR["risk_distribution"][level] = _MONITOR["risk_distribution"].get(level, 0) + 1
    return {**res, "latency_ms": round(elapsed_ms, 2)}


@router.get("/api/v1/ml/monitoring")
def ml_monitoring() -> dict[str, Any]:
    count = int(_MONITOR["prediction_count"])
    avg_ms = (_MONITOR["total_latency_ms"] / count) if count else 0.0
    return {
        "model_version": _MONITOR["model_version"],
        "graph_backend": _GRAPH.backend,
        "prediction_count": count,
        "avg_latency_ms": round(avg_ms, 2),
        "risk_distribution": _MONITOR["risk_distribution"],
        "note": "In-process runtime telemetry; production drift monitoring requires labelled real-world feedback.",
    }


@router.post("/api/v1/intelligence/investigate")
def intelligence_investigate(payload: dict[str, Any]) -> dict[str, Any]:
    """Run XGBoost -> SHAP -> Graph -> Unified Intelligence Engine workflow."""
    ml_result = ml_predict(payload)
    payee = str(payload.get("payee_upi_id") or "")
    distinct_reporters = _GRAPH.distinct_reporter_count(payee) if payee else 0
    graph_risk = "HIGH" if distinct_reporters >= 2 else ("LOW" if _GRAPH.backend == "neo4j" else "UNKNOWN")
    unified = aggregate_intelligence({
        "transaction_id": ml_result.get("transaction_id"),
        "ml_fraud_probability": ml_result.get("fraud_probability"),
        "call_deepfake_probability": payload.get("call_deepfake_probability"),
        "call_scam_intents": payload.get("call_scam_intents"),
        "sim_swap_detected": payload.get("sim_swap_detected"),
        "graph_risk": graph_risk,
        "distinct_reporters": distinct_reporters,
    })
    graph_findings = {
        "backend": _GRAPH.backend,
        "payee_upi_id": payee or None,
        "distinct_reporters": distinct_reporters,
        "graph_risk": graph_risk,
    }
    account_id = payload.get("account_id")
    device_id = payload.get("device_id")
    if account_id and payee:
        _GRAPH.record_transaction_relation(str(account_id), payee, str(device_id) if device_id else None)
    saved = save_investigation(
        ml_prediction=ml_result,
        graph_findings=graph_findings,
        unified_assessment=unified,
        account_id=str(account_id) if account_id else None,
        metadata={"device_id": device_id} if device_id else {},
    )
    return {
        "investigation_id": saved["investigation_id"],
        "created_at": saved["created_at"],
        "ml_prediction": ml_result,
        "graph": graph_findings,
        "unified_assessment": unified,
    }


@router.get("/api/v1/graph/rings")
def graph_rings(min_accounts: int = 2) -> dict[str, Any]:
    return _GRAPH.detect_fraud_rings(min_accounts=min_accounts)


@router.get("/api/v1/graph/traverse/{account_id}")
def graph_traverse(account_id: str, max_hops: int = 2) -> dict[str, Any]:
    return _GRAPH.discover_connected_accounts(account_id=account_id, max_hops=max_hops)


@router.get("/api/v1/intelligence/history")
def intelligence_history(
    limit: int = 20,
    offset: int = 0,
    q: str | None = None,
    risk_level: str | None = None,
) -> dict[str, Any]:
    return list_investigations(limit=limit, offset=offset, q=q, risk_level=risk_level)


@router.get("/api/v1/intelligence/history/{investigation_id}")
def intelligence_history_detail(investigation_id: str) -> dict[str, Any]:
    rec = get_investigation(investigation_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Investigation not found")
    return rec


@router.post("/api/v1/intelligence/assess")
def intelligence_assess(payload: dict[str, Any]) -> dict[str, Any]:
    return aggregate_intelligence(payload)

