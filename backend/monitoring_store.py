"""Persistent SQLAlchemy monitoring store for REKHA 3.3.

Uses DATABASE_URL (PostgreSQL in production) or local SQLite fallback so
prediction/investigation telemetry survives restarts without storing PII or
raw transaction payloads.
"""
from __future__ import annotations

import os
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Boolean, Column, DateTime, Float, String, create_engine, func, text
from sqlalchemy.orm import declarative_base, sessionmaker

Base = declarative_base()


class MonitoringEvent(Base):
    __tablename__ = "ml_monitoring_events"

    event_id = Column(String(64), primary_key=True, index=True)
    event_type = Column(String(32), index=True, nullable=False)  # "prediction" | "investigation"
    risk_level = Column(String(32), index=True, nullable=False, default="UNKNOWN")
    recommended_action = Column(String(64), nullable=True)
    latency_ms = Column(Float, nullable=False, default=0.0)
    model_version = Column(String(64), nullable=False, default="paysim_xgb_v1")
    human_approval_required = Column(Boolean, nullable=False, default=False)
    success = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime, nullable=False, index=True)


def _get_engine(db_url: str | None = None):
    url = db_url or os.getenv("DATABASE_URL") or "sqlite:///./rekha_local.db"
    connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
    return create_engine(url, future=True, connect_args=connect_args)


_ENGINE = _get_engine()
SessionLocal = sessionmaker(bind=_ENGINE, autoflush=False, autocommit=False, future=True)
if _ENGINE.dialect.name == "sqlite":
    Base.metadata.create_all(bind=_ENGINE)


def record_monitoring_event(
    *,
    event_type: str,
    risk_level: str = "UNKNOWN",
    latency_ms: float = 0.0,
    model_version: str = "paysim_xgb_v1",
    recommended_action: str | None = None,
    human_approval_required: bool = False,
    success: bool = True,
) -> bool:
    """Persist an aggregate-only telemetry event; returns False on DB error without raising."""
    try:
        row = MonitoringEvent(
            event_id=f"MON_{uuid.uuid4().hex[:12].upper()}",
            event_type=event_type,
            risk_level=risk_level or "UNKNOWN",
            recommended_action=recommended_action,
            latency_ms=max(0.0, float(latency_ms)),
            model_version=model_version,
            human_approval_required=bool(human_approval_required),
            success=bool(success),
            created_at=datetime.now(timezone.utc),
        )
        with SessionLocal() as db:
            db.add(row)
            db.commit()
        return True
    except Exception:
        return False


def get_monitoring_summary(model_version: str = "paysim_xgb_v1", graph_backend: str = "in_memory_fallback") -> dict[str, Any]:
    with SessionLocal() as db:
        pred_count = db.query(func.count(MonitoringEvent.event_id)).filter(MonitoringEvent.event_type == "prediction").scalar() or 0
        inv_count = db.query(func.count(MonitoringEvent.event_id)).filter(MonitoringEvent.event_type == "investigation").scalar() or 0
        avg_lat = (
            db.query(func.avg(MonitoringEvent.latency_ms))
            .filter(MonitoringEvent.event_type == "prediction")
            .scalar()
        )
        rows = (
            db.query(MonitoringEvent.risk_level, func.count(MonitoringEvent.event_id))
            .group_by(MonitoringEvent.risk_level)
            .all()
        )
    dist = {"LOW": 0, "MEDIUM": 0, "HIGH": 0, "CRITICAL": 0, "UNKNOWN": 0}
    for lvl, cnt in rows:
        dist[str(lvl)] = int(cnt)
    return {
        "model_version": model_version,
        "graph_backend": graph_backend,
        "storage_backend": _ENGINE.dialect.name,
        "prediction_count": int(pred_count),
        "investigation_count": int(inv_count),
        "avg_latency_ms": round(float(avg_lat or 0.0), 2),
        "risk_distribution": dist,
        "note": "Persistent aggregate telemetry (no PII or raw transaction payloads).",
    }


def get_monitoring_health(graph_backend: str) -> dict[str, Any]:
    db_status = "ok"
    try:
        with _ENGINE.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        db_status = "unavailable"
    neo4j_status = "live" if graph_backend == "neo4j" else "fallback_only"
    return {
        "database": {"dialect": _ENGINE.dialect.name, "status": db_status},
        "graph": {"backend": graph_backend, "status": neo4j_status},
    }


def get_monitoring_history(
    *,
    interval: str = "daily",
    start_dt: datetime | None = None,
    end_dt: datetime | None = None,
) -> dict[str, Any]:
    """Return hourly or daily aggregate monitoring buckets (no PII or raw payloads)."""
    fmt = "%Y-%m-%dT%H:00:00Z" if interval == "hourly" else "%Y-%m-%d"
    with SessionLocal() as db:
        q = db.query(MonitoringEvent)
        if start_dt is not None:
            q = q.filter(MonitoringEvent.created_at >= start_dt)
        if end_dt is not None:
            q = q.filter(MonitoringEvent.created_at <= end_dt)
        rows = q.order_by(MonitoringEvent.created_at.asc()).all()

    buckets: dict[str, dict[str, Any]] = {}
    for row in rows:
        key = row.created_at.strftime(fmt) if row.created_at else "unknown"
        b = buckets.setdefault(
            key,
            {
                "bucket": key,
                "predictions": 0,
                "investigations": 0,
                "success_count": 0,
                "failure_count": 0,
                "latency_sum": 0.0,
                "risk_distribution": {},
                "action_distribution": {},
            },
        )
        if row.event_type == "prediction":
            b["predictions"] += 1
            b["latency_sum"] += float(row.latency_ms or 0.0)
        elif row.event_type == "investigation":
            b["investigations"] += 1
        if row.success:
            b["success_count"] += 1
        else:
            b["failure_count"] += 1
        lvl = str(row.risk_level or "UNKNOWN")
        b["risk_distribution"][lvl] = b["risk_distribution"].get(lvl, 0) + 1
        if row.recommended_action:
            act = str(row.recommended_action)
            b["action_distribution"][act] = b["action_distribution"].get(act, 0) + 1

    items: list[dict[str, Any]] = []
    for key in sorted(buckets.keys()):
        b = buckets[key]
        preds = b.pop("predictions")
        lat_sum = b.pop("latency_sum")
        items.append({**b, "predictions": preds, "avg_latency_ms": round(lat_sum / preds, 2) if preds else 0.0})

    return {"interval": interval, "bucket_count": len(items), "items": items}

