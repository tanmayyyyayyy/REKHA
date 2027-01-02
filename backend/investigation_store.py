"""Persistent SQLAlchemy store for REKHA 2.5 intelligence investigations.

Uses DATABASE_URL (PostgreSQL in production) or local SQLite fallback
(`sqlite:///./rekha_local.db`) so records survive backend restarts without
requiring extra dependencies.
"""
from __future__ import annotations

import os
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import Boolean, Column, DateTime, Integer, JSON, String, create_engine, or_
from sqlalchemy.orm import declarative_base, sessionmaker

Base = declarative_base()


class InvestigationRecord(Base):
    __tablename__ = "intelligence_investigations"

    investigation_id = Column(String(64), primary_key=True, index=True)
    transaction_id = Column(String(128), index=True, nullable=False)
    account_id = Column(String(128), index=True, nullable=True)
    payee_upi_id = Column(String(128), index=True, nullable=True)
    created_at = Column(DateTime, nullable=False, index=True)
    final_risk = Column(String(32), index=True, nullable=False)
    risk_score = Column(Integer, nullable=False, default=0)
    recommended_action = Column(String(64), nullable=False)
    human_approval_required = Column(Boolean, nullable=False, default=False)
    ml_prediction = Column(JSON, nullable=True)
    shap_explanations = Column(JSON, nullable=True)
    graph_findings = Column(JSON, nullable=True)
    investigation_metadata = Column(JSON, nullable=True)


def _get_engine(db_url: str | None = None):
    url = db_url or os.getenv("DATABASE_URL") or "sqlite:///./rekha_local.db"
    connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
    return create_engine(url, future=True, connect_args=connect_args)


_ENGINE = _get_engine()
SessionLocal = sessionmaker(bind=_ENGINE, autoflush=False, autocommit=False, future=True)
if _ENGINE.dialect.name == "sqlite":
    Base.metadata.create_all(bind=_ENGINE)


def _serialize(row: InvestigationRecord) -> dict[str, Any]:
    created = row.created_at
    iso = (
        created.replace(tzinfo=timezone.utc).isoformat()
        if created and created.tzinfo is None
        else (created.isoformat() if created else None)
    )
    return {
        "investigation_id": row.investigation_id,
        "transaction_id": row.transaction_id,
        "account_id": row.account_id,
        "payee_upi_id": row.payee_upi_id,
        "created_at": iso,
        "final_risk": row.final_risk,
        "risk_score": row.risk_score,
        "recommended_action": row.recommended_action,
        "human_approval_required": bool(row.human_approval_required),
        "ml_prediction": row.ml_prediction,
        "shap_explanations": row.shap_explanations,
        "graph_findings": row.graph_findings,
        "investigation_metadata": row.investigation_metadata,
        "unified_assessment": {
            "transaction_id": row.transaction_id,
            "final_risk": row.final_risk,
            "risk_score": row.risk_score,
            "recommended_action": row.recommended_action,
            "human_approval_required": bool(row.human_approval_required),
        },
    }


def save_investigation(
    *,
    ml_prediction: dict[str, Any],
    graph_findings: dict[str, Any],
    unified_assessment: dict[str, Any],
    account_id: str | None = None,
    metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    inv_id = f"INV_{uuid.uuid4().hex[:12].upper()}"
    row = InvestigationRecord(
        investigation_id=inv_id,
        transaction_id=str(unified_assessment.get("transaction_id") or "TXN_UNKNOWN"),
        account_id=account_id,
        payee_upi_id=graph_findings.get("payee_upi_id"),
        created_at=datetime.now(timezone.utc),
        final_risk=str(unified_assessment.get("final_risk") or "UNKNOWN"),
        risk_score=int(unified_assessment.get("risk_score") or 0),
        recommended_action=str(unified_assessment.get("recommended_action") or "ALLOW"),
        human_approval_required=bool(unified_assessment.get("human_approval_required")),
        ml_prediction=ml_prediction,
        shap_explanations=(ml_prediction or {}).get("explanations") or [],
        graph_findings=graph_findings,
        investigation_metadata=metadata or {},
    )
    with SessionLocal() as db:
        db.add(row)
        db.commit()
        db.refresh(row)
        return _serialize(row)


def list_investigations(
    *,
    limit: int = 20,
    offset: int = 0,
    q: str | None = None,
    risk_level: str | None = None,
) -> dict[str, Any]:
    with SessionLocal() as db:
        query = db.query(InvestigationRecord)
        if q and q.strip():
            like = f"%{q.strip()}%"
            query = query.filter(
                or_(
                    InvestigationRecord.investigation_id.ilike(like),
                    InvestigationRecord.transaction_id.ilike(like),
                    InvestigationRecord.payee_upi_id.ilike(like),
                    InvestigationRecord.account_id.ilike(like),
                )
            )
        if risk_level and risk_level.strip():
            query = query.filter(InvestigationRecord.final_risk == risk_level.strip().upper())
        total = query.count()
        rows = (
            query.order_by(InvestigationRecord.created_at.desc())
            .offset(max(0, offset))
            .limit(max(1, min(limit, 100)))
            .all()
        )
        return {"total": total, "limit": limit, "offset": offset, "items": [_serialize(r) for r in rows]}


def get_investigation(investigation_id: str) -> dict[str, Any] | None:
    with SessionLocal() as db:
        row = (
            db.query(InvestigationRecord)
            .filter(InvestigationRecord.investigation_id == investigation_id)
            .first()
        )
        return _serialize(row) if row else None

