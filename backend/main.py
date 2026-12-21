"""REKHA FastAPI Backend — Real-Time Payment Fraud Defence API."""

from __future__ import annotations

from dataclasses import asdict
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from rekha_engine.layer1 import Layer1Request, TransactionType, assess_layer1
from rekha_engine.layer2 import (
    Layer2Request,
    SequenceEvent,
    SequenceEventType,
    assess_layer2,
    fuse_layers,
)
from rekha_engine.ledger import DutyOfCareLedger

app = FastAPI(
    title="REKHA — Real-Time Payment Fraud Defence API",
    version="0.2.0",
    description="Dual-layer explainable fraud intelligence, Silent Guardian workflow, and SHA-256 Duty-of-Care Ledger.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ledger = DutyOfCareLedger()

# User-set Rekha Rules (in-memory prototype state)
rekha_rules: dict[str, Any] = {
    "new_payee_cooling_off_limit": 10000,
    "cooling_off_minutes": 30,
    "primary_guardian_timeout_s": 60,
    "secondary_guardian_timeout_s": 120,
}


class Layer1Payload(BaseModel):
    transaction_type: TransactionType = "COLLECT_REQUEST"
    payee_upi_id: str = "refund.support@okaxis"
    amount: float = 25000.0
    note: str = "Refund pending. Approve to receive."
    qr_link: str | None = None
    user_median_amount: float = 2500.0
    is_new_beneficiary: bool = True
    new_payee_tx_count_1h: int = 1
    active_unknown_call: bool = False
    screen_share_on: bool = False


class SequenceEventPayload(BaseModel):
    event_type: SequenceEventType
    hours_ago: float = 0.0


class Layer2Payload(BaseModel):
    events: list[SequenceEventPayload] = Field(default_factory=list)
    is_declared_planned: bool = False
    declared_hours_in_advance: float = 24.0


class FusedPayload(BaseModel):
    layer1: Layer1Payload
    layer2: Layer2Payload


class DecisionPayload(BaseModel):
    actor: str  # "USER", "GUARDIAN", "BANK"
    action: str  # "CANCEL", "VERIFY", "CONTACT_GUARDIAN", "REPORT", "GUARDIAN_APPROVE", "GUARDIAN_DENY", "BANK_RELEASE", "EMERGENCY_OVERRIDE"
    scenario: str = "CUSTOM"
    risk_level: str = "LOW"
    risk_score: int = 0
    notes: str = ""


class RekhaRulesPayload(BaseModel):
    new_payee_cooling_off_limit: int = 10000
    cooling_off_minutes: int = 30


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "rekha-backend"}


@app.get("/api/rules")
def get_rules() -> dict[str, Any]:
    return rekha_rules


@app.post("/api/rules")
def update_rules(payload: RekhaRulesPayload) -> dict[str, Any]:
    rekha_rules["new_payee_cooling_off_limit"] = payload.new_payee_cooling_off_limit
    rekha_rules["cooling_off_minutes"] = payload.cooling_off_minutes
    ledger.append("REKHA_RULES_UPDATED", payload.model_dump())
    return rekha_rules


@app.post("/api/assess/layer1")
def api_assess_layer1(payload: Layer1Payload) -> dict[str, Any]:
    res = assess_layer1(Layer1Request(**payload.model_dump()))
    data = asdict(res)
    ledger.append("LAYER1_ASSESSMENT", data)
    return data


@app.post("/api/assess/layer2")
def api_assess_layer2(payload: Layer2Payload) -> dict[str, Any]:
    events = [SequenceEvent(**e.model_dump()) for e in payload.events]
    res = assess_layer2(
        Layer2Request(
            events=events,
            is_declared_planned=payload.is_declared_planned,
            declared_hours_in_advance=payload.declared_hours_in_advance,
        )
    )
    data = asdict(res)
    ledger.append("LAYER2_ASSESSMENT", data)
    return data


@app.post("/api/assess/fused")
def api_assess_fused(payload: FusedPayload) -> dict[str, Any]:
    l1 = assess_layer1(Layer1Request(**payload.layer1.model_dump()))
    events = [SequenceEvent(**e.model_dump()) for e in payload.layer2.events]
    l2 = assess_layer2(
        Layer2Request(
            events=events,
            is_declared_planned=payload.layer2.is_declared_planned,
            declared_hours_in_advance=payload.layer2.declared_hours_in_advance,
        )
    )
    fused_score, fused_level, fused_action = fuse_layers(l1.risk_score, l2.risk_score)
    cooling_off_triggered = (
        payload.layer1.is_new_beneficiary
        and payload.layer1.amount > rekha_rules["new_payee_cooling_off_limit"]
    )
    result = {
        "fused_score": fused_score,
        "risk_level": fused_level,
        "recommended_action": fused_action,
        "guardian_alert": fused_level in ("HIGH", "CRITICAL"),
        "silent_guardian_decoy": payload.layer1.screen_share_on,
        "cooling_off_triggered": cooling_off_triggered,
        "latency_ms": round(l1.latency_ms + l2.latency_ms, 3),
        "layer1": asdict(l1),
        "layer2": asdict(l2),
    }
    ledger.append("FUSED_ASSESSMENT", result)
    return result


@app.post("/api/decision")
def api_record_decision(payload: DecisionPayload) -> dict[str, Any]:
    if payload.action == "GUARDIAN_APPROVE" and payload.risk_level == "CRITICAL":
        raise HTTPException(
            status_code=403,
            detail="Guardian approval alone never releases a CRITICAL hold; only the simulated bank can.",
        )
    entry = ledger.append("DECISION", payload.model_dump())
    return asdict(entry)


@app.get("/api/ledger")
def api_get_ledger() -> dict[str, Any]:
    valid, message = ledger.verify_chain()
    return {
        "count": len(ledger.entries()),
        "verified": valid,
        "message": message,
        "entries": ledger.entries(),
    }


@app.get("/api/ledger/verify")
def api_verify_ledger() -> dict[str, Any]:
    valid, message = ledger.verify_chain()
    return {"verified": valid, "message": message}


@app.post("/api/ledger/tamper/{index}")
def api_tamper_ledger(index: int) -> dict[str, Any]:
    ok = ledger.tamper_row(index)
    if not ok:
        raise HTTPException(status_code=404, detail="Ledger entry not found")
    valid, message = ledger.verify_chain()
    return {"tampered_index": index, "verified": valid, "message": message}


@app.post("/api/ledger/reset")
def api_reset_ledger() -> dict[str, str]:
    ledger.reset()
    return {"status": "reset"}


@app.get("/api/scenarios")
def api_scenarios() -> dict[str, Any]:
    return {
        "demo1_fake_collect": {
            "title": "Demo 1: Fake Collect Request (₹25,000)",
            "description": "Watchlisted ID sends a ₹25,000 collect request: 'Refund pending. Approve to receive.'",
            "layer1": {
                "transaction_type": "COLLECT_REQUEST",
                "payee_upi_id": "refund.support@okaxis",
                "amount": 25000,
                "note": "Refund pending. Approve to receive.",
                "user_median_amount": 2500,
                "is_new_beneficiary": True,
                "new_payee_tx_count_1h": 1,
                "active_unknown_call": False,
                "screen_share_on": False,
            },
            "layer2": {"events": [], "is_declared_planned": False},
        },
        "demo2_digital_arrest": {
            "title": "Demo 2: Digital Arrest (₹4,80,000)",
            "description": "Same day: FD broken, new payee, limit raised, ₹4.8 lakh transfer, screen shared.",
            "layer1": {
                "transaction_type": "PAY",
                "payee_upi_id": "new.mule@okaxis",
                "amount": 480000,
                "note": "Verification deposit",
                "user_median_amount": 4000,
                "is_new_beneficiary": True,
                "new_payee_tx_count_1h": 1,
                "active_unknown_call": True,
                "screen_share_on": True,
            },
            "layer2": {
                "events": [
                    {"event_type": "FD_LIQUIDATION", "hours_ago": 2},
                    {"event_type": "NEW_BENEFICIARY", "hours_ago": 1},
                    {"event_type": "LIMIT_INCREASE", "hours_ago": 0.5},
                    {"event_type": "LARGE_FIRST_TRANSFER", "hours_ago": 0},
                ],
                "is_declared_planned": False,
            },
        },
    }
