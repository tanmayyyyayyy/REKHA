"""REKHA 3.0.1 — Secured ML, Graph & Unified Intelligence FastAPI routes."""
from __future__ import annotations

import json
import os
import threading
import time
from collections import defaultdict, deque
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from intelligence_engine import aggregate_intelligence
from investigation_store import get_investigation, list_investigations, save_investigation
from ml_pipeline.neo4j_adapter import FraudGraphAdapter
from ml_pipeline.predict import DEFAULT_MODEL_PATH, predict_transaction
from monitoring_store import (
    get_monitoring_health,
    get_monitoring_history,
    get_monitoring_summary,
    record_monitoring_event,
)
from rekha_engine.auth import AuthUser, get_current_user, require_role

router = APIRouter(tags=["rekha-intelligence"])
METRICS_PATH = DEFAULT_MODEL_PATH.parent / "metrics.json"
_GRAPH = FraudGraphAdapter()
_MONITOR: dict[str, Any] = {
    "model_version": "paysim_xgb_v1",
    "prediction_count": 0,
    "total_latency_ms": 0.0,
    "risk_distribution": {"LOW": 0, "MEDIUM": 0, "HIGH": 0, "CRITICAL": 0, "UNKNOWN": 0},
}


class MlPredictRequest(BaseModel):
    transaction_id: str = Field(default="TXN_UNKNOWN", min_length=1, max_length=128)
    step: float = Field(default=1.0, ge=0, le=100000)
    type: Literal["PAYMENT", "TRANSFER", "CASH_OUT", "DEBIT", "CASH_IN"] = "TRANSFER"
    amount: float = Field(default=0.0, ge=0, le=1e12)
    oldbalanceOrg: float = Field(default=0.0, ge=0, le=1e12)
    newbalanceOrig: float = Field(default=0.0, ge=0, le=1e12)
    oldbalanceDest: float = Field(default=0.0, ge=0, le=1e12)
    newbalanceDest: float = Field(default=0.0, ge=0, le=1e12)


class IntelligenceAssessRequest(BaseModel):
    transaction_id: str = Field(default="TXN_UNKNOWN", min_length=1, max_length=128)
    ml_fraud_probability: float | None = Field(default=None, ge=0.0, le=1.0)
    call_deepfake_probability: float | None = Field(default=None, ge=0.0, le=1.0)
    call_scam_intents: list[str] = Field(default_factory=list, max_length=20)
    sim_swap_detected: bool | None = None
    graph_risk: Literal["LOW", "MEDIUM", "HIGH", "UNKNOWN"] = "UNKNOWN"
    distinct_reporters: int = Field(default=0, ge=0, le=100000)


class InvestigateRequest(MlPredictRequest):
    account_id: str | None = Field(default=None, max_length=128)
    payee_upi_id: str | None = Field(default=None, max_length=128)
    device_id: str | None = Field(default=None, max_length=128)
    call_deepfake_probability: float | None = Field(default=None, ge=0.0, le=1.0)
    call_scam_intents: list[str] = Field(default_factory=list, max_length=20)
    sim_swap_detected: bool | None = None


_RATE_BUCKETS: dict[str, deque[float]] = defaultdict(deque)
_RATE_LOCK = threading.Lock()


def check_rate_limit(key: str, limit_per_min: int | None = None) -> None:
    """In-process sliding-window rate limiter returning HTTP 429 with Retry-After when exceeded."""
    if limit_per_min is not None:
        limit = limit_per_min
    else:
        try:
            limit = int(os.getenv("REKHA_RATE_LIMIT_PER_MIN", "60"))
        except ValueError:
            limit = 60
    if limit <= 0:
        return
    now = time.monotonic()
    window_start = now - 60.0
    with _RATE_LOCK:
        bucket = _RATE_BUCKETS[key]
        while bucket and bucket[0] < window_start:
            bucket.popleft()
        if len(bucket) >= limit:
            retry_after = max(1, int(60.0 - (now - bucket[0])) + 1)
            raise HTTPException(
                status_code=429,
                detail="Rate limit exceeded. Try again shortly.",
                headers={"Retry-After": str(retry_after)},
            )
        bucket.append(now)


def _run_predict(data: dict[str, Any]) -> dict[str, Any]:
    t0 = time.perf_counter()
    res = predict_transaction(data)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    _MONITOR["prediction_count"] += 1
    _MONITOR["total_latency_ms"] += elapsed_ms
    level = res.get("risk_level", "UNKNOWN")
    _MONITOR["risk_distribution"][level] = _MONITOR["risk_distribution"].get(level, 0) + 1
    record_monitoring_event(
        event_type="prediction",
        risk_level=level,
        latency_ms=elapsed_ms,
        model_version=_MONITOR["model_version"],
        success=bool(res.get("model_loaded", True)),
    )
    return {**res, "latency_ms": round(elapsed_ms, 2)}


@router.get("/api/v1/ml/model/status")
def ml_model_status(user: AuthUser = Depends(get_current_user)) -> dict[str, Any]:
    return {
        "model_loaded": DEFAULT_MODEL_PATH.exists(),
        "model_path": str(DEFAULT_MODEL_PATH.name),
        "metrics_available": METRICS_PATH.exists(),
        "benchmark_note": "Trained on synthetic PaySim benchmark — not real-world UPI fraud accuracy.",
    }


@router.get("/api/v1/ml/model/metrics")
def ml_model_metrics(user: AuthUser = Depends(get_current_user)) -> dict[str, Any]:
    if not METRICS_PATH.exists():
        return {"available": False, "metrics": None}
    return {"available": True, **json.loads(METRICS_PATH.read_text(encoding="utf-8"))}


@router.post("/api/v1/ml/predict")
def ml_predict(payload: MlPredictRequest, user: AuthUser = Depends(get_current_user)) -> dict[str, Any]:
    check_rate_limit(f"predict:{user.uid}")
    return _run_predict(payload.model_dump())


@router.get("/api/v1/ml/monitoring")
def ml_monitoring(user: AuthUser = Depends(require_role("admin", "bank_reviewer"))) -> dict[str, Any]:
    return get_monitoring_summary(model_version=_MONITOR["model_version"], graph_backend=_GRAPH.backend)


@router.get("/api/v1/ml/monitoring/health")
def ml_monitoring_health(user: AuthUser = Depends(require_role("admin", "bank_reviewer"))) -> dict[str, Any]:
    return get_monitoring_health(graph_backend=_GRAPH.backend)


@router.get("/api/v1/ml/monitoring/history")
def ml_monitoring_history(
    interval: Literal["hourly", "daily"] = "daily",
    start_date: str | None = None,
    end_date: str | None = None,
    user: AuthUser = Depends(require_role("admin", "bank_reviewer")),
) -> dict[str, Any]:
    from datetime import datetime

    start_dt = None
    end_dt = None
    try:
        if start_date:
            start_dt = datetime.fromisoformat(start_date.replace("Z", "+00:00"))
        if end_date:
            end_dt = datetime.fromisoformat(end_date.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=f"Invalid date format: {exc}") from exc
    if start_dt and end_dt and start_dt > end_dt:
        raise HTTPException(status_code=422, detail="start_date must be <= end_date")
    if start_dt and end_dt and (end_dt - start_dt).days > 90:
        raise HTTPException(status_code=422, detail="Date range cannot exceed 90 days")
    return get_monitoring_history(interval=interval, start_dt=start_dt, end_dt=end_dt)


@router.post("/api/v1/intelligence/investigate")
def intelligence_investigate(
    payload: InvestigateRequest,
    user: AuthUser = Depends(get_current_user),
) -> dict[str, Any]:
    """Run XGBoost -> SHAP -> Graph -> Unified Intelligence Engine workflow."""
    check_rate_limit(f"investigate:{user.uid}")
    data = payload.model_dump()
    ml_result = _run_predict(data)
    payee = (payload.payee_upi_id or "").strip()
    distinct_reporters = _GRAPH.distinct_reporter_count(payee) if payee else 0
    graph_risk = "HIGH" if distinct_reporters >= 2 else ("LOW" if _GRAPH.backend == "neo4j" else "UNKNOWN")
    unified = aggregate_intelligence({
        "transaction_id": ml_result.get("transaction_id"),
        "ml_fraud_probability": ml_result.get("fraud_probability"),
        "call_deepfake_probability": payload.call_deepfake_probability,
        "call_scam_intents": payload.call_scam_intents,
        "sim_swap_detected": payload.sim_swap_detected,
        "graph_risk": graph_risk,
        "distinct_reporters": distinct_reporters,
    })
    graph_findings = {
        "backend": _GRAPH.backend,
        "payee_upi_id": payee or None,
        "distinct_reporters": distinct_reporters,
        "graph_risk": graph_risk,
    }
    account_id = (payload.account_id or "").strip() or None
    device_id = (payload.device_id or "").strip() or None
    if account_id and payee:
        _GRAPH.record_transaction_relation(account_id, payee, device_id)
    saved = save_investigation(
        ml_prediction=ml_result,
        graph_findings=graph_findings,
        unified_assessment=unified,
        account_id=account_id,
        metadata={"device_id": device_id, "requested_by": user.uid} if device_id else {"requested_by": user.uid},
    )
    record_monitoring_event(
        event_type="investigation",
        risk_level=str(unified.get("final_risk") or "UNKNOWN"),
        latency_ms=float(ml_result.get("latency_ms") or 0.0),
        model_version=_MONITOR["model_version"],
        recommended_action=str(unified.get("recommended_action") or ""),
        human_approval_required=bool(unified.get("human_approval_required")),
        success=True,
    )
    return {
        "investigation_id": saved["investigation_id"],
        "created_at": saved["created_at"],
        "ml_prediction": ml_result,
        "graph": graph_findings,
        "unified_assessment": unified,
    }


@router.get("/api/v1/graph/rings")
def graph_rings(
    min_accounts: int = Query(default=2, ge=2, le=50),
    user: AuthUser = Depends(require_role("admin", "bank_reviewer", "guardian")),
) -> dict[str, Any]:
    return _GRAPH.detect_fraud_rings(min_accounts=min_accounts)


@router.get("/api/v1/graph/traverse/{account_id}")
def graph_traverse(
    account_id: str,
    max_hops: int = Query(default=2, ge=1, le=4),
    user: AuthUser = Depends(require_role("admin", "bank_reviewer", "guardian")),
) -> dict[str, Any]:
    return _GRAPH.discover_connected_accounts(account_id=account_id, max_hops=max_hops)


@router.get("/api/v1/intelligence/history")
def intelligence_history(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=100000),
    q: str | None = Query(default=None, max_length=128),
    risk_level: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"] | None = None,
    user: AuthUser = Depends(require_role("admin", "bank_reviewer", "guardian")),
) -> dict[str, Any]:
    res = list_investigations(limit=limit, offset=offset, q=q, risk_level=risk_level)
    if user.role not in {"admin", "bank_reviewer"}:
        filtered = [
            item
            for item in res["items"]
            if (item.get("investigation_metadata") or {}).get("requested_by") in (None, user.uid)
        ]
        return {**res, "items": filtered, "total": len(filtered)}
    return res


@router.get("/api/v1/intelligence/history/{investigation_id}")
def intelligence_history_detail(
    investigation_id: str,
    user: AuthUser = Depends(require_role("admin", "bank_reviewer", "guardian")),
) -> dict[str, Any]:
    rec = get_investigation(investigation_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Investigation not found")
    if user.role not in {"admin", "bank_reviewer"}:
        owner = (rec.get("investigation_metadata") or {}).get("requested_by")
        if owner and owner != user.uid:
            raise HTTPException(status_code=403, detail="Not authorized to view this investigation")
    return rec


@router.post("/api/v1/intelligence/assess")
def intelligence_assess(
    payload: IntelligenceAssessRequest,
    user: AuthUser = Depends(get_current_user),
) -> dict[str, Any]:
    return aggregate_intelligence(payload.model_dump())
