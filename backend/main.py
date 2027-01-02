"""REKHA FastAPI Backend — Pilot-Ready Sandbox API."""

from __future__ import annotations

import json
import os
import time
import uuid
from dataclasses import asdict
from datetime import datetime, timezone
from decimal import Decimal
from threading import Lock
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, field_validator

from rekha_engine.auth import (
    AuthUser,
    Role,
    create_sandbox_token,
    get_current_user,
    hash_password,
    pseudonymize_uid,
    require_role,
    revoke_token,
    verify_password,
    verify_token,
)
from rekha_engine.db import Base, InvestigationCaseRow, PaymentCheckRow, ScamScanEvidenceRow, SessionLocal, UserRow, engine
from rekha_engine.lakshman import bank_router
from rekha_engine.layer1 import Layer1Request, TransactionType, assess_layer1
from rekha_engine.layer2 import (
    Layer2Request,
    SequenceEvent,
    SequenceEventType,
    assess_layer2,
    fuse_layers,
)
from rekha_engine.ledger import DutyOfCareLedger
from rekha_engine.ml_shadow import run_shadow_evaluation
from rekha_engine.benchmark import run_ablation, run_benchmark
from rekha_engine.coercion_dna import counterfactual_explanations
from rekha_engine.scam_graph import build_scam_graph
from rekha_engine.payment_context import payment_context
from rekha_engine.analytics_routes import router as analytics_router
from rekha_engine.profile_routes import router as profile_router
from rekha_engine.financial_profile import retrieve_profile
from rekha_engine.financial_profile import recipient_insights
from rekha_engine.assessment_context import profile_assessment_context
from rekha_engine.assessment_architecture import build_assessment_envelope
from rekha_engine.v2_flags import V2Flags
from rekha_engine.scam_scanner import MAX_SCAN_CHARS, PATTERNS, analyze_content
from rekha_engine.partner import (
    PartnerContext,
    check_idempotency,
    get_partner,
    save_idempotency,
    sign_webhook_payload,
)

DEMO_MODE = os.getenv("DEMO_MODE", "false").lower() == "true"

app = FastAPI(
    title="REKHA — Real-Time Payment Fraud Defence API",
    version="1.0.0",
    description="Dual-layer explainable fraud intelligence, Silent Guardian workflow, Partner API (/v1), and SHA-256 Duty-of-Care Ledger.",
)
app.include_router(analytics_router)
app.include_router(profile_router)

CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response

ledger = DutyOfCareLedger()

# In-memory sandbox stores (PostgreSQL-ready via db.py + Alembic)
rekha_rules: dict[str, Any] = {
    "new_payee_cooling_off_limit": 10000,
    "cooling_off_minutes": 30,
    "primary_guardian_timeout_s": 60,
    "secondary_guardian_timeout_s": 120,
}
user_assessments: dict[str, list[dict[str, Any]]] = {}
user_settings: dict[str, dict[str, Any]] = {}
simulated_bank_feed: dict[str, list[dict[str, Any]]] = {}
check_owners: dict[str, str] = {}
scam_reports: list[dict[str, Any]] = []


class ScamReportPayload(BaseModel):
    phone_number: str = Field(default="", max_length=32)
    upi_id: str = Field(default="", max_length=100)
    scam_type: str = Field(default="Digital Arrest / Impersonation Call", max_length=100)
    notes: str = Field(default="", max_length=1000)


report_lock = Lock()
REPORT_AGE_SECONDS = 30 * 24 * 60 * 60


def recent_destination_reports(upi_id: str) -> list[dict[str, Any]]:
    cutoff = time.time() - REPORT_AGE_SECONDS
    with report_lock:
        return [report.copy() for report in scam_reports if report["upi_id"] == upi_id
                and report.get("received_at", 0) >= cutoff]


@app.post("/api/reports")
def submit_scam_report(payload: ScamReportPayload,
                       authorization: str | None = Header(default=None)) -> dict[str, Any]:
    phone = payload.phone_number.strip()
    upi = payload.upi_id.strip().lower()
    if not phone and not upi:
        raise HTTPException(status_code=400, detail="Provide at least a phone number or UPI ID")
    reporter = get_current_user(authorization) if authorization else None
    reporter_key = pseudonymize_uid(reporter.uid) if reporter else None
    with report_lock:
        cutoff = time.time() - REPORT_AGE_SECONDS
        duplicate = next((report for report in scam_reports if reporter_key and upi
                          and report.get("reporter_key") == reporter_key and report["upi_id"] == upi
                          and report.get("received_at", 0) >= cutoff), None)
        if duplicate:
            return {"report_id": duplicate["report_id"], "status": "duplicate"}
        record = {
            "report_id": f"rpt_{uuid.uuid4().hex[:8]}",
            "phone_number": phone, "upi_id": upi,
            "scam_type": payload.scam_type.strip() or "Other", "notes": payload.notes.strip(),
            "reporter_key": reporter_key, "received_at": time.time(), "review_status": "UNREVIEWED",
        }
        scam_reports.append(record)
    ledger.append("SCAM_REPORT", {"report_id": record["report_id"], "identified_reporter": bool(reporter_key)})
    return {"report_id": record["report_id"], "status": "recorded"}


@app.get("/api/reports")
def list_scam_reports(user: AuthUser = Depends(require_role("admin", "bank_reviewer"))) -> list[dict[str, Any]]:
    with report_lock:
        return [{key: value for key, value in report.items() if key != "reporter_key"}
                for report in reversed(scam_reports)]


class TranslatePayload(BaseModel):
    text: str
    target_language_code: str = "hi-IN"
    source_language_code: str = "en-IN"


@app.post("/api/translate")
def translate_text(payload: TranslatePayload) -> dict[str, Any]:
    api_key = os.getenv("SARVAM_API_KEY", "").strip()
    if not api_key:
        return {"translated_text": payload.text, "provider": "none", "configured": False}
    import httpx
    try:
        r = httpx.post(
            "https://api.sarvam.ai/translate",
            headers={"api-subscription-key": api_key, "Content-Type": "application/json"},
            json={
                "input": payload.text,
                "source_language_code": payload.source_language_code,
                "target_language_code": payload.target_language_code,
            },
            timeout=10.0,
        )
        r.raise_for_status()
        data = r.json()
        return {
            "translated_text": data.get("translated_text", payload.text),
            "provider": "sarvam",
            "configured": True,
        }
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Sarvam translate failed: {exc}")


class ReportReview(BaseModel):
    evidence_checked: bool


@app.post("/api/reports/{report_id}/review")
def review_scam_report(report_id: str, body: ReportReview,
                       user: AuthUser = Depends(require_role("admin", "bank_reviewer"))) -> dict[str, str]:
    with report_lock:
        report = next((report for report in scam_reports if report["report_id"] == report_id), None)
        if report is None:
            raise HTTPException(404, "Report not found")
        status = "EVIDENCE_CHECKED" if body.evidence_checked else "UNREVIEWED"
        report["review_status"] = status
        ledger.append("SCAM_REPORT_REVIEWED", {"report_id": report_id, "review_status": status})
    return {"status": status}


@app.get("/api/report-destinations")
def report_destinations(user: AuthUser = Depends(require_role("admin", "bank_reviewer"))) -> list[dict[str, Any]]:
    with report_lock:
        destinations = {report["upi_id"] for report in scam_reports if report["upi_id"]}
    groups = []
    for upi in sorted(destinations):
        reports = recent_destination_reports(upi)
        accounts = {report["reporter_key"] for report in reports if report["reporter_key"]}
        if reports:
            groups.append({
                "upi_id": upi, "distinct_accounts": len(accounts),
                "anonymous_count": sum(report["reporter_key"] is None for report in reports),
                "reports": [{key: report[key] for key in ("report_id", "scam_type", "received_at", "review_status", "notes")}
                            for report in reports],
            })
    return sorted(groups, key=lambda group: -group["distinct_accounts"])
guardian_links: dict[str, dict[str, Any]] = {}  # payer_uid -> {guardian_uid, status}
bank_holds: dict[str, dict[str, Any]] = {}
partner_records: dict[str, list[dict[str, Any]]] = {}
ws_connections: dict[str, list[WebSocket]] = {}


class Layer1Payload(BaseModel):
    transaction_type: TransactionType = "COLLECT_REQUEST"
    payee_upi_id: str = "refund.support@okaxis"
    amount: float = Field(default=25000.0, gt=0, allow_inf_nan=False)
    note: str = "Refund pending. Approve to receive."
    qr_link: str | None = None
    # This default is for the generic demo/partner API only. Customer-facing
    # check routes replace it with a fresh owner profile or None.
    user_median_amount: float | None = Field(default=2500.0, gt=0, allow_inf_nan=False)
    is_new_beneficiary: bool = True
    new_payee_tx_count_1h: int = 1
    lang: str = "en"
    active_unknown_call: bool = False
    told_keep_secret: bool = False
    asked_screen_share: bool = False
    screen_share_on: bool = False
    sequence_events: list[SequenceEventPayload] = Field(default_factory=list)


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
    assessment_id: str | None = Field(default=None, min_length=1, max_length=80)


class DecisionPayload(BaseModel):
    actor: str
    action: str
    scenario: str = "CUSTOM"
    risk_level: str = "LOW"
    risk_score: int = 0
    notes: str = ""


class RekhaRulesPayload(BaseModel):
    new_payee_cooling_off_limit: int = 10000
    cooling_off_minutes: int = 30


class SandboxTokenRequest(BaseModel):
    uid: str
    role: Role
    email: str = ""


class GuardianInvitePayload(BaseModel):
    guardian_uid: str


class HoldResolvePayload(BaseModel):
    decision: str  # "RELEASE" or "REJECT"
    reason: str = ""


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "service": "rekha-backend", "demo_mode": DEMO_MODE}


@app.post("/api/auth/sandbox-token")
def issue_sandbox_token(payload: SandboxTokenRequest) -> dict[str, str]:
    if not DEMO_MODE:
        raise HTTPException(status_code=404, detail="Not found")
    token = create_sandbox_token(payload.uid, payload.role, payload.email)
    return {"access_token": token, "token_type": "bearer", "uid": payload.uid, "role": payload.role}


def _seed_default_users() -> None:
    Base.metadata.create_all(bind=engine)
    if not DEMO_MODE:
        return
    defaults = [
        ("admin", "admin123", "admin"),
        ("guardian1", "guard123", "guardian"),
        ("investigator1", "inv123", "bank_reviewer"),
    ]
    with SessionLocal() as db:
        for uname, pwd, role in defaults:
            if not db.query(UserRow).filter(UserRow.username == uname).first():
                db.add(
                    UserRow(
                        user_id=f"usr_{uuid.uuid4().hex[:8]}",
                        username=uname,
                        password_hash=hash_password(pwd),
                        role=role,
                        is_active=1,
                    )
                )
        db.commit()


_seed_default_users()


class LoginPayload(BaseModel):
    username: str
    password: str


class RegisterPayload(BaseModel):
    username: str
    password: str
    role: Role
    email: str = ""


@app.post("/api/auth/login")
def auth_login(payload: LoginPayload) -> dict[str, str]:
    from datetime import datetime, timezone

    with SessionLocal() as db:
        u = db.query(UserRow).filter(UserRow.username == payload.username).first()
        if not u or not verify_password(payload.password, u.password_hash):
            raise HTTPException(status_code=401, detail="Invalid credentials")
        if not u.is_active:
            raise HTTPException(status_code=403, detail="Account disabled")
        u.last_login = datetime.now(timezone.utc)
        db.commit()
        token = create_sandbox_token(u.username, u.role)  # type: ignore[arg-type]
        return {"access_token": token, "token_type": "bearer", "uid": u.username, "role": u.role}


@app.post("/api/auth/register")
def auth_register(payload: RegisterPayload, user: AuthUser = Depends(require_role("admin"))) -> dict[str, str]:
    with SessionLocal() as db:
        if db.query(UserRow).filter(UserRow.username == payload.username).first():
            raise HTTPException(status_code=409, detail="Username already exists")
        row = UserRow(
            user_id=f"usr_{uuid.uuid4().hex[:8]}",
            username=payload.username,
            email=payload.email,
            password_hash=hash_password(payload.password),
            role=payload.role,
            is_active=1,
        )
        db.add(row)
        db.commit()
        return {"username": payload.username, "role": payload.role}


@app.post("/api/auth/logout")
def auth_logout(authorization: str | None = Header(default=None)) -> dict[str, str]:
    if authorization and authorization.startswith("Bearer "):
        revoke_token(authorization.removeprefix("Bearer ").strip())
    return {"status": "logged_out"}


@app.get("/api/auth/verify")
def auth_verify(user: AuthUser = Depends(get_current_user)) -> dict[str, str]:
    """Return the authenticated identity needed to scope local encrypted workspaces."""
    return {"uid": user.uid, "role": user.role}


@app.get("/api/payer/assessments")
def get_my_assessments(user: AuthUser = Depends(get_current_user)) -> list[dict[str, Any]]:
    return user_assessments.get(user.uid, [])


@app.get("/api/payer/assessments/{target_uid}")
def get_user_assessments(target_uid: str, user: AuthUser = Depends(get_current_user)) -> list[dict[str, Any]]:
    if user.uid != target_uid and user.role != "admin":
        raise HTTPException(status_code=403, detail="Cannot read another user's data")
    return user_assessments.get(target_uid, [])


@app.post("/api/guardian/invite")
def invite_guardian(payload: GuardianInvitePayload, user: AuthUser = Depends(require_role("payer"))) -> dict[str, Any]:
    link = {"payer_uid": user.uid, "guardian_uid": payload.guardian_uid, "status": "PENDING"}
    guardian_links[user.uid] = link
    ledger.append("GUARDIAN_INVITE", {"user_ref": pseudonymize_uid(user.uid), "status": "PENDING"})
    return link


@app.post("/api/guardian/accept/{payer_uid}")
def accept_guardian(payer_uid: str, user: AuthUser = Depends(require_role("guardian"))) -> dict[str, Any]:
    link = guardian_links.get(payer_uid)
    if not link or link["guardian_uid"] != user.uid:
        raise HTTPException(status_code=404, detail="No matching guardian invite")
    link["status"] = "COOLING_OFF"
    link["active_after"] = time.time() + 24 * 3600  # 24h waiting period before active
    ledger.append("GUARDIAN_ACCEPTED", {"user_ref": pseudonymize_uid(payer_uid), "status": "COOLING_OFF"})
    return link


@app.post("/api/guardian/revoke")
def revoke_guardian(user: AuthUser = Depends(require_role("payer"))) -> dict[str, Any]:
    link = guardian_links.get(user.uid)
    if not link:
        raise HTTPException(status_code=404, detail="No guardian link found")
    link["status"] = "REVOKED"
    ledger.append("GUARDIAN_REVOKED", {"user_ref": pseudonymize_uid(user.uid), "status": "REVOKED"})
    return link


@app.get("/api/bank/holds")
def list_bank_holds(user: AuthUser = Depends(require_role("bank_reviewer", "admin"))) -> list[dict[str, Any]]:
    return list(bank_holds.values())


@app.post("/api/bank/holds/{hold_id}/resolve")
def resolve_bank_hold(
    hold_id: str,
    payload: HoldResolvePayload,
    user: AuthUser = Depends(require_role("bank_reviewer", "admin")),
) -> dict[str, Any]:
    hold = bank_holds.get(hold_id)
    if not hold:
        raise HTTPException(status_code=404, detail="Hold not found")
    hold["status"] = payload.decision
    hold["resolved_by"] = user.uid
    hold["reason"] = payload.reason
    ledger.append("BANK_HOLD_RESOLVED", {"hold_id": hold_id, "decision": payload.decision})
    return hold


@app.get("/api/privacy/export")
def export_my_data(user: AuthUser = Depends(get_current_user)) -> dict[str, Any]:
    return {
        "uid": user.uid,
        "role": user.role,
        "settings": user_settings.get(user.uid, {}),
        "guardian_link": guardian_links.get(user.uid),
        "assessments": user_assessments.get(user.uid, []),
    }


@app.delete("/api/privacy/me")
def delete_my_data(user: AuthUser = Depends(get_current_user)) -> dict[str, str]:
    user_assessments.pop(user.uid, None)
    user_settings.pop(user.uid, None)
    guardian_links.pop(user.uid, None)
    ledger.append("USER_DATA_DELETED", {"user_ref": pseudonymize_uid(user.uid)})
    return {"status": "deleted", "note": "Ledger chain remains intact via pseudonymous IDs."}


@app.get("/api/rules")
def get_rules() -> dict[str, Any]:
    return rekha_rules


@app.post("/api/rules")
def update_rules(payload: RekhaRulesPayload, user: AuthUser = Depends(require_role("admin"))) -> dict[str, Any]:
    rekha_rules["new_payee_cooling_off_limit"] = payload.new_payee_cooling_off_limit
    rekha_rules["cooling_off_minutes"] = payload.cooling_off_minutes
    ledger.append("REKHA_RULES_UPDATED", payload.model_dump())
    return rekha_rules


@app.post("/api/assess/layer1")
def api_assess_layer1(payload: Layer1Payload) -> dict[str, Any]:
    try:
        res = assess_layer1(Layer1Request(**payload.model_dump(exclude={"told_keep_secret", "asked_screen_share", "sequence_events", "lang"})))
    except ValueError as problem:
        raise HTTPException(status_code=422, detail=str(problem)) from problem
    data = asdict(res)
    ledger.append("LAYER1_ASSESSMENT", {"risk_score": data["risk_score"], "risk_level": data["risk_level"]})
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
    ledger.append("LAYER2_ASSESSMENT", {"risk_score": data["risk_score"], "risk_level": data["risk_level"]})
    return data


def _assess_fused(payload: FusedPayload, personal_profile: dict[str, Any] | None = None) -> dict[str, Any]:
    layer1_data = payload.layer1.model_dump(exclude={"told_keep_secret", "asked_screen_share", "sequence_events", "lang"})
    if personal_profile and personal_profile.get("used_for_amount_baseline"):
        median_minor = personal_profile.get("historical_median_minor")
        if isinstance(median_minor, int) and median_minor > 0:
            layer1_data["user_median_amount"] = float(Decimal(median_minor) / 100)
    try:
        l1 = assess_layer1(Layer1Request(**layer1_data))
    except ValueError as problem:
        raise HTTPException(status_code=422, detail=str(problem)) from problem
    events = [SequenceEvent(**e.model_dump()) for e in payload.layer2.events]
    l2 = assess_layer2(
        Layer2Request(
            events=events,
            is_declared_planned=payload.layer2.is_declared_planned,
            declared_hours_in_advance=payload.layer2.declared_hours_in_advance,
        )
    )
    fused_score, fused_level, fused_action = fuse_layers(l1.risk_score, l2.risk_score)
    if l2.recommended_action == "INDEPENDENT_VERIFICATION" and fused_level != "CRITICAL":
        fused_action = "BANK_SIDE_HOLD_REVIEW"
    result = {
        "fused_score": fused_score,
        "risk_level": fused_level,
        "recommended_action": fused_action,
        "guardian_alert": fused_level in ("HIGH", "CRITICAL"),
        "silent_guardian_decoy": payload.layer1.screen_share_on,
        "latency_ms": round(l1.latency_ms + l2.latency_ms, 3),
        "layer1": asdict(l1),
        "layer2": asdict(l2),
    }
    if fused_level == "CRITICAL" or l2.recommended_action == "INDEPENDENT_VERIFICATION":
        hold_id = f"hold_{uuid.uuid4().hex[:8]}"
        bank_holds[hold_id] = {
            "hold_id": hold_id,
            "amount": payload.layer1.amount,
            "risk_score": fused_score,
            "status": "HELD",
            "created_at": time.time(),
        }
        result["hold_id"] = hold_id
    ledger.append("FUSED_ASSESSMENT", {"risk_score": fused_score, "risk_level": fused_level})
    if personal_profile is not None:
        result["assessment_context"] = personal_profile
    return result


@app.post("/api/assess/fused")
def api_assess_fused(payload: FusedPayload) -> dict[str, Any]:
    return _assess_fused(payload)


def _unavailable_profile_context(status: str, reason: str) -> dict[str, Any]:
    context, _ = profile_assessment_context(None)
    context["status"] = status
    context["limitations"] = [reason, "This rule-based assessment is not a calibrated probability and cannot guarantee a safe payment."]
    return context


def bank_payment_profile(authorization: str | None, loopback: bool,
                         recipient_name: str | None = None) -> dict[str, Any]:
    if not loopback:
        return _unavailable_profile_context("local_only", "The saved statement profile is not available outside the local application.")
    if not V2Flags.from_env().payment_insights:
        return _unavailable_profile_context("disabled", "Personal profile assessment is disabled by feature flags.")
    if not authorization:
        return _unavailable_profile_context("signed_out", "Sign in to use a saved statement profile for this assessment.")
    user = get_current_user(authorization)
    if user.role not in ("payer", "admin"):
        raise HTTPException(status_code=403, detail="A REKHA payer account is required for personal history assessment")
    profile = retrieve_profile(user.uid)
    if not profile:
        return _unavailable_profile_context("missing", "No saved statement profile was available to this assessment.")
    recipient = recipient_insights(user.uid, recipient_name) if recipient_name else None
    context, _ = profile_assessment_context(profile, recipient)
    return context


def assess_lakshman(payload: dict[str, Any], personal_profile: dict[str, Any] | None = None) -> dict[str, Any]:
    parsed = FusedPayload.model_validate(payload)
    if not personal_profile or not personal_profile.get("used_for_amount_baseline"):
        parsed.layer1.user_median_amount = None
    result = _assess_fused(parsed, personal_profile)
    context = dict(personal_profile or _unavailable_profile_context("unavailable", "A saved statement profile was not available to this assessment."))
    amount_minor = int((Decimal(str(parsed.layer1.amount)) * 100).quantize(Decimal("1")))
    p95_minor = context.get("historical_p95_minor")
    amount_observation = {
        "status": "above_historical_p95" if context.get("status") == "available"
        and isinstance(p95_minor, int) and p95_minor > 0 and amount_minor > p95_minor else "not_above_or_unavailable",
        "current_amount_minor": amount_minor,
        "historical_p95_minor": p95_minor if context.get("status") == "available" else None,
    }
    observations = []
    if amount_observation["status"] == "above_historical_p95":
        observations.append({
            "code": "HISTORICAL_P95_AMOUNT",
            "what": "The proposed amount is above the 95th-percentile reference in the saved outgoing-payment history.",
            "why": "This is an unusual amount pattern worth checking; it does not show that the recipient is fraudulent.",
            "source": "saved_statement_profile",
            "current_amount_minor": amount_minor,
            "historical_p95_minor": p95_minor,
            "action": "Verify the amount and recipient using a contact method you already trust.",
        })
    if "Confirmed high-risk beneficiary" in result["layer1"].get("risk_factors", []):
        observations.append({
            "code": "HIGH_RISK_BENEFICIARY",
            "what": "The entered UPI ID matches an item in REKHA’s synthetic demo watchlist.",
            "why": "This demo list is a reason to pause and verify; it is not a real-time bank or network confirmation.",
            "source": "synthetic_demo_watchlist",
            "action": "Do not proceed until you verify the destination with your bank or the intended recipient through a trusted channel.",
        })
    if "Unusual amount" in result["layer1"].get("risk_factors", []):
        observations.append({
            "code": "UNUSUAL_AMOUNT",
            "what": "The proposed amount exceeded three times the supplied median reference.",
            "why": "An amount difference is a personal-pattern signal, not evidence that a scam occurred.",
            "source": "saved_statement_profile" if context.get("used_for_amount_baseline") else "generic_assessment_input",
            "action": "Check the amount and payment reason independently.",
        })
    if "New/unknown beneficiary" in result["layer1"].get("risk_factors", []):
        observations.append({
            "code": "NEW_BENEFICIARY",
            "what": "This beneficiary was introduced in the Lakshman demo account.",
            "why": "A new destination deserves careful checking but is not by itself a fraud finding.",
            "source": "simulated_bank_event",
            "action": "Verify the UPI ID using a contact method you already trust.",
        })
    for event_type in result["layer2"].get("triggered_events", []):
        observations.append({
            "code": event_type,
            "what": f"A {event_type.lower().replace('_', ' ')} event was recorded in the Lakshman demo.",
            "why": "Recent account changes can matter when reviewing a transfer.",
            "source": "simulated_bank_event",
            "action": "Open the bank app directly and verify recent changes before continuing.",
        })
    context.update({
        "score_basis": "rule_based_heuristic_not_probability",
        "amount_observation": amount_observation,
        "observations": observations,
        "missing_inputs": [
            "This screen does not receive scam messages, call or screen-share answers, QR scan evidence, device signals, or live bank verification.",
            "Statement recipient history is an exact name match and does not prove that the current payment destination is genuine.",
        ],
        "next_action": (
            "Do not confirm this simulation; verify recent bank changes through a channel you independently trust."
            if result["risk_level"] in ("HIGH", "CRITICAL") else
            "Verify the recipient and amount independently before continuing."
            if result["risk_level"] == "MEDIUM" or observations else
            "No configured rule crossed a warning band. Check the recipient and reason yourself before confirming."
        ),
    })
    flags = V2Flags.from_env()
    if flags.hybrid_assessment:
        context["hybrid_assessment"] = build_assessment_envelope(
            assessment_id=parsed.assessment_id or uuid.uuid4().hex,
            transaction_domain="lakshman_simulation",
            amount_minor=amount_minor,
            transaction_type=parsed.layer1.transaction_type,
            profile=context,
            temporal_available=bool(parsed.layer2.events),
            scam_inputs=[],
            evidence=context["observations"],
            hybrid_enabled=flags.hybrid_assessment,
            model_enabled=flags.model_inference,
            available_model_features={"amount_minor", "transaction_type", "recipient_identifier"},
        )
    result["assessment_context"] = context
    return result


app.include_router(bank_router(lambda: DEMO_MODE, assess_lakshman, bank_payment_profile))


@app.post("/api/decision")
def api_record_decision(payload: DecisionPayload) -> dict[str, Any]:
    if payload.action == "GUARDIAN_APPROVE" and payload.risk_level == "CRITICAL":
        raise HTTPException(
            status_code=403,
            detail="Guardian approval alone never releases a CRITICAL hold; only the simulated bank can.",
        )
    return ledger.append("DECISION", payload.model_dump())


@app.get("/api/ledger")
def api_get_ledger(user: AuthUser = Depends(require_role("bank_reviewer", "guardian", "admin"))) -> dict[str, Any]:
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


@app.get("/api/audit/verify")
def api_audit_verify() -> dict[str, Any]:
    valid, message = ledger.verify_chain()
    return {"verified": valid, "message": message}


@app.get("/api/dashboard/metrics")
def api_dashboard_metrics(user: AuthUser = Depends(require_role("bank_reviewer", "guardian", "admin"))) -> dict[str, Any]:
    with SessionLocal() as db:
        rows = db.query(InvestigationCaseRow).all()
        return {
            "total_flagged": len(rows),
            "pending": sum(1 for r in rows if r.status == "PENDING"),
            "held_amount": sum(r.amount for r in rows if r.status in ("PENDING", "UNDER_INVESTIGATION", "ESCALATED")),
            "escalated": sum(1 for r in rows if r.status == "ESCALATED"),
            "resolved": sum(1 for r in rows if r.status == "RESOLVED"),
            "high_risk": sum(1 for r in rows if r.risk_score >= 60),
        }


@app.post("/api/ledger/tamper/{index}")
def api_tamper_ledger(index: int) -> dict[str, Any]:
    if not DEMO_MODE:
        raise HTTPException(status_code=404, detail="Not found")
    ok = ledger.tamper_row(index)
    if not ok:
        raise HTTPException(status_code=404, detail="Ledger entry not found")
    valid, message = ledger.verify_chain()
    return {"tampered_index": index, "verified": valid, "message": message}


@app.post("/api/ledger/reset")
def api_reset_ledger() -> dict[str, str]:
    if not DEMO_MODE:
        raise HTTPException(status_code=404, detail="Not found")
    ledger.reset()
    return {"status": "reset"}


@app.post("/v1/assess")
def v1_partner_assess(
    payload: FusedPayload,
    partner: PartnerContext = Depends(get_partner),
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
) -> dict[str, Any]:
    cached = check_idempotency(partner.partner_id, idempotency_key)
    if cached is not None:
        return cached
    res = api_assess_fused(payload)
    res["partner_id"] = partner.partner_id
    res["webhook_signature"] = sign_webhook_payload(partner.webhook_secret, json.dumps(res, sort_keys=True))
    partner_records.setdefault(partner.partner_id, []).append(res)
    save_idempotency(partner.partner_id, idempotency_key, res)
    return res


# Simulated, expiring checkout attempts. IDs are unguessable capabilities.
checkout_attempts: dict[str, dict[str, Any]] = {}
checkout_lock = Lock()


class CheckoutConfirmation(BaseModel):
    revision: int
    independently_verified: bool = False


def get_checkout(checkout_id: str, partner: PartnerContext) -> dict[str, Any]:
    attempt = checkout_attempts.get(checkout_id)
    if (not DEMO_MODE or not attempt or attempt["partner"] != partner.partner_id
            or attempt["expires"] <= time.monotonic()):
        raise HTTPException(404, "Demo checkout unavailable or expired")
    return attempt


@app.post("/v1/demo/checkouts")
def start_checkout(payload: FusedPayload, partner: PartnerContext = Depends(get_partner)):
    if not DEMO_MODE:
        raise HTTPException(404, "Demo checkout is disabled")
    with checkout_lock:
        now = time.monotonic()
        for key in list(checkout_attempts):
            if checkout_attempts[key]["expires"] <= now:
                del checkout_attempts[key]
        if len(checkout_attempts) >= 128:
            raise HTTPException(429, "Too many demo checkouts")
        checkout_id = uuid.uuid4().hex
        snapshot = {"checkout_id": checkout_id, "revision": 0,
                    "result": api_assess_fused(payload), "confirmed": False}
        checkout_attempts[checkout_id] = {"payload": payload, "partner": partner.partner_id,
                                         "expires": now + 600, "snapshot": snapshot}
        return snapshot.copy()


@app.get("/v1/demo/checkouts/{checkout_id}")
def read_checkout(checkout_id: str, partner: PartnerContext = Depends(get_partner)):
    with checkout_lock:
        return get_checkout(checkout_id, partner)["snapshot"].copy()


@app.post("/v1/demo/checkouts/{checkout_id}/limit-increase")
def checkout_limit_increase(checkout_id: str, partner: PartnerContext = Depends(get_partner)):
    with checkout_lock:
        attempt = get_checkout(checkout_id, partner)
        snapshot = attempt["snapshot"]
        if snapshot["confirmed"]:
            raise HTTPException(409, "Checkout is already complete")
        payload = attempt["payload"]
        if not any(event.event_type == "LIMIT_INCREASE" for event in payload.layer2.events):
            data = payload.model_dump()
            data["layer2"]["events"].append({"event_type": "LIMIT_INCREASE", "hours_ago": 0})
            updated = FusedPayload.model_validate(data)
            snapshot.update(result=api_assess_fused(updated), revision=snapshot["revision"] + 1)
            attempt["payload"] = updated
        return {"revision": snapshot["revision"]}


@app.post("/v1/demo/checkouts/{checkout_id}/confirm")
def confirm_checkout(checkout_id: str, body: CheckoutConfirmation,
                     partner: PartnerContext = Depends(get_partner)):
    with checkout_lock:
        snapshot = get_checkout(checkout_id, partner)["snapshot"]
        if body.revision != snapshot["revision"]:
            raise HTTPException(409, "Risk changed. Review the updated decision.")
        result = snapshot["result"]
        if result.get("hold_id") or result["risk_level"] in {"HIGH", "CRITICAL"}:
            raise HTTPException(409, "Simulated checkout is held for review")
        if result["risk_level"] == "MEDIUM" and not body.independently_verified:
            raise HTTPException(409, "Independent verification is required")
        snapshot["confirmed"] = True
        return snapshot.copy()


@app.get("/v1/records")
def v1_partner_records(partner: PartnerContext = Depends(get_partner)) -> list[dict[str, Any]]:
    return partner_records.get(partner.partner_id, [])


@app.get("/api/ml/shadow-metrics")
def api_shadow_metrics() -> dict[str, Any]:
    return asdict(run_shadow_evaluation())


@app.get("/api/benchmark")
def api_benchmark() -> dict[str, Any]:
    return run_benchmark(1000)


@app.get("/api/ablation")
def api_ablation() -> dict[str, Any]:
    return run_ablation(1000)


@app.get("/api/scam-graph")
def api_scam_graph() -> dict[str, Any]:
    return build_scam_graph()


class MessageCheckPayload(BaseModel):
    text: str
    lang: str = "en"


class ScamScanPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    input_type: str = Field(pattern=r"^(message|screenshot|invoice|qr|url)$")
    content: str = Field(min_length=1, max_length=MAX_SCAN_CHARS)
    extraction: str = Field(default="user_provided_text", pattern=r"^(user_provided_text|browser_ocr|pdf_text|pdf_text_partial|qr_payload|url_input)$")


class ScamEvidenceSavePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    scan_id: str = Field(pattern=r"^[A-Za-z0-9_-]{12,64}$")
    input_type: str = Field(pattern=r"^(message|screenshot|invoice|qr|url)$")
    indicator_codes: list[str] = Field(min_length=1, max_length=20)
    consent: bool

    @field_validator("indicator_codes")
    @classmethod
    def validate_codes(cls, codes: list[str]) -> list[str]:
        allowed = {code for code, *_ in PATTERNS}
        allowed.update({"LEGACY_SCAM_PHRASE", "URL_STRUCTURE_REVIEW"})
        cleaned = list(dict.fromkeys(codes))
        if any(code not in allowed for code in cleaned):
            raise ValueError("Only scanner indicator codes can be saved")
        return cleaned


SCAM_PHRASES = (
    "digital arrest",
    "share your screen",
    "approve to receive",
    "kyc suspended",
    "kyc is suspended",
    "share otp",
    "customs parcel",
    "डिजिटल अरेस्ट",
    "स्क्रीन शेयर",
    "रिफंड",
    "केवाईसी",
    "account block ho jayega",
    "otp batao",
    "abhi bhejo",
    "screen share karo",
    "police case",
    "guaranteed returns",
    "risk-free investment",
    "double your money",
    "send funds to unlock profit",
    "गारंटीड रिटर्न",
    "पैसा दोगुना",
)


def scam_message_hits(text: str) -> list[str]:
    import re

    low = text.lower()
    hits = []
    for phrase in SCAM_PHRASES:
        for m in re.finditer(re.escape(phrase), low):
            before = low[max(0, m.start() - 15) : m.start()]
            after = low[m.end() : m.end() + 40]
            if re.search(r"\bnever\b", before):
                continue
            if re.search(r"\b(nahi toh|warna|der mat)\b", after):
                hits.append(phrase)
                break
            if re.search(r"^\s*,?\s*mat\b|\bpaise na bhejein\b|\bnahi maangta\b", after):
                continue
            hits.append(phrase)
            break
    return hits


@app.post("/api/message-check")
def check_scam_message(payload: MessageCheckPayload) -> dict[str, Any]:
    hits = scam_message_hits(payload.text)
    if hits:
        return {
            "flagged": True,
            "matched_signals": hits,
            "verdict": "Don't pay yet. Potential coercion or scam message.",
        }
    return {
        "flagged": False,
        "matched_signals": [],
        "verdict": "No warning signs found. Still verify with your bank directly.",
    }


def _scan_user(user: AuthUser) -> AuthUser:
    if user.role not in ("payer", "admin"):
        raise HTTPException(status_code=403, detail="A REKHA payer account is required")
    if not V2Flags.from_env().multimodal_scanner:
        raise HTTPException(status_code=404, detail="Multimodal scanner is disabled")
    return user


@app.post("/api/scam-scan")
def run_scam_scan(payload: ScamScanPayload) -> dict[str, Any]:
    if not V2Flags.from_env().multimodal_scanner:
        raise HTTPException(status_code=404, detail="Multimodal scanner is disabled")
    try:
        return analyze_content(payload.content, payload.input_type,
                               legacy_matcher=scam_message_hits, extraction=payload.extraction)
    except ValueError as problem:
        raise HTTPException(status_code=422, detail=str(problem)) from problem


def _scan_evidence_dict(row: ScamScanEvidenceRow) -> dict[str, Any]:
    created = row.created_at
    if created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    return {
        "scan_id": row.scan_id, "input_type": row.input_type,
        "indicator_codes": list(row.indicators), "source": row.source,
        "verification": "unverified_user_submitted_content",
        "created_at": created.astimezone(timezone.utc).isoformat(),
        "content_retained": False,
    }


@app.post("/api/scam-evidence")
def save_scam_evidence(payload: ScamEvidenceSavePayload,
                       user: AuthUser = Depends(get_current_user)) -> dict[str, Any]:
    _scan_user(user)
    if payload.consent is not True:
        raise HTTPException(status_code=400, detail="Explicit consent is required to save scan evidence")
    with SessionLocal() as db:
        existing = db.get(ScamScanEvidenceRow, payload.scan_id)
        if existing:
            if existing.owner_uid != user.uid:
                raise HTTPException(status_code=404, detail="Scan evidence not found")
            return _scan_evidence_dict(existing)
        row = ScamScanEvidenceRow(
            scan_id=payload.scan_id, owner_uid=user.uid, input_type=payload.input_type,
            indicators=payload.indicator_codes, source="local_rules",
            created_at=datetime.now(timezone.utc),
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        return _scan_evidence_dict(row)


@app.get("/api/scam-evidence")
def list_scam_evidence(user: AuthUser = Depends(get_current_user)) -> list[dict[str, Any]]:
    _scan_user(user)
    with SessionLocal() as db:
        rows = (db.query(ScamScanEvidenceRow).filter(ScamScanEvidenceRow.owner_uid == user.uid)
                .order_by(ScamScanEvidenceRow.created_at.desc()).limit(100).all())
        return [_scan_evidence_dict(row) for row in rows]


@app.delete("/api/scam-evidence/{scan_id}")
def delete_scam_evidence(scan_id: str,
                         user: AuthUser = Depends(get_current_user)) -> dict[str, Any]:
    _scan_user(user)
    with SessionLocal() as db:
        row = db.query(ScamScanEvidenceRow).filter(
            ScamScanEvidenceRow.scan_id == scan_id, ScamScanEvidenceRow.owner_uid == user.uid,
        ).first()
        if not row:
            raise HTTPException(status_code=404, detail="Scan evidence not found")
        db.delete(row)
        db.commit()
    return {"deleted": True, "scan_id": scan_id}


class AnalystFeedbackPayload(BaseModel):
    label: str  # CONFIRM_FRAUD or FALSE_ALARM
    note: str = ""


@app.post("/api/cases/{case_id}/feedback")
def record_analyst_feedback(
    case_id: str,
    payload: AnalystFeedbackPayload,
    user: AuthUser = Depends(require_role("bank_reviewer", "admin")),
) -> dict[str, Any]:
    """Store analyst feedback in the audit ledger without auto-retraining."""
    label = payload.label.upper()
    if label not in ("CONFIRM_FRAUD", "FALSE_ALARM"):
        raise HTTPException(status_code=400, detail="Label must be CONFIRM_FRAUD or FALSE_ALARM")
    entry = ledger.append("ANALYST_FEEDBACK", {"case_id": case_id, "label": label, "note": payload.note})
    return {"case_id": case_id, "label": label, "audit_index": entry["index"]}


investigation_cases: dict[str, dict[str, Any]] = {}


class CaseCreatePayload(BaseModel):
    customer_id: str = "cust_001"
    payee_upi_id: str = "refund.support@okaxis"
    amount: float = 25000.0
    transaction_type: TransactionType = "COLLECT_REQUEST"
    note: str = "Refund pending. Approve to receive."
    tx_fingerprint: str | None = None


class CaseActionPayload(BaseModel):
    action: str  # APPROVE, HOLD, ESCALATE, REJECT
    reason: str = ""
    actor: str = "GUARDIAN"


def _case_to_dict(r: InvestigationCaseRow) -> dict[str, Any]:
    return {
        "case_id": r.case_id,
        "customer_id": r.customer_id,
        "payee_upi_id": r.payee_upi_id,
        "amount": r.amount,
        "risk_score": r.risk_score,
        "risk_level": r.risk_level,
        "triggered_rules": r.triggered_rules,
        "explanation": r.explanation,
        "status": r.status,
        "assigned_to": r.assigned_to,
        "notes": r.notes,
        "resolved_at": r.resolved_at.isoformat() if r.resolved_at else None,
    }


@app.post("/api/cases")
def create_investigation_case(payload: CaseCreatePayload, user: AuthUser = Depends(get_current_user)) -> dict[str, Any]:
    with SessionLocal() as db:
        if payload.tx_fingerprint:
            existing = db.query(InvestigationCaseRow).filter(
                InvestigationCaseRow.tx_fingerprint == payload.tx_fingerprint
            ).first()
            if existing:
                return _case_to_dict(existing)

        res = assess_layer1(
            Layer1Request(
                transaction_type=payload.transaction_type,
                payee_upi_id=payload.payee_upi_id,
                amount=payload.amount,
                note=payload.note,
            )
        )
        case_id = f"case_{uuid.uuid4().hex[:8]}"
        row = InvestigationCaseRow(
            case_id=case_id,
            tx_fingerprint=payload.tx_fingerprint,
            customer_id=payload.customer_id,
            payee_upi_id=res.payee_upi_id,
            amount=int(res.amount),
            risk_score=res.risk_score,
            risk_level=res.risk_level,
            triggered_rules=res.risk_factors,
            explanation=res.explanation,
            status="PENDING",
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        ledger.append(
            "CASE_CREATED",
            {
                "transaction_id": case_id,
                "previous_status": "NONE",
                "new_status": "PENDING",
                "action": "FLAGGED",
                "reason": res.explanation,
                "actor": "SYSTEM",
            },
        )
        return _case_to_dict(row)


@app.get("/api/cases")
def list_investigation_cases(
    status: str | None = None,
    sort_by: str = "risk_score",
    user: AuthUser = Depends(require_role("bank_reviewer", "guardian", "admin")),
) -> list[dict[str, Any]]:
    with SessionLocal() as db:
        q = db.query(InvestigationCaseRow)
        if status and status != "ALL":
            q = q.filter(InvestigationCaseRow.status == status)
        rows = q.all()
        items = [_case_to_dict(r) for r in rows]
    if sort_by == "amount":
        items.sort(key=lambda c: c["amount"], reverse=True)
    else:
        items.sort(key=lambda c: c["risk_score"], reverse=True)
    return items


@app.post("/api/cases/{case_id}/action")
def act_on_case(
    case_id: str,
    payload: CaseActionPayload,
    caller: AuthUser = Depends(require_role("bank_reviewer", "guardian", "admin")),
) -> dict[str, Any]:
    action = payload.action.upper()
    if caller.role == "bank_reviewer" and action in ("APPROVE", "HOLD", "REJECT"):
        raise HTTPException(status_code=403, detail="Investigator cannot approve, hold, or reject")
    if action in ("APPROVE", "REJECT") and not payload.reason.strip():
        raise HTTPException(status_code=400, detail="Reason is required to approve or reject a high-risk case")
    status_map = {
        "APPROVE": "RESOLVED",
        "REJECT": "RESOLVED",
        "HOLD": "UNDER_INVESTIGATION",
        "ESCALATE": "ESCALATED",
    }
    if action not in status_map:
        raise HTTPException(status_code=400, detail="Invalid action")

    with SessionLocal() as db:
        row = db.query(InvestigationCaseRow).filter(InvestigationCaseRow.case_id == case_id).first()
        if not row:
            raise HTTPException(status_code=404, detail="Case not found")
        prev_status = row.status
        row.status = status_map[action]
        row.notes = payload.reason
        if row.status == "RESOLVED":
            from datetime import datetime, timezone
            row.resolved_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(row)
        ledger.append(
            f"CASE_{action}",
            {
                "transaction_id": case_id,
                "previous_status": prev_status,
                "new_status": row.status,
                "action": action,
                "reason": payload.reason,
                "actor": payload.actor,
            },
        )
        return _case_to_dict(row)


@app.post("/api/counterfactual")
def api_counterfactual(payload: Layer2Payload) -> dict[str, Any]:
    events = [SequenceEvent(**e.model_dump()) for e in payload.events]
    req = Layer2Request(
        events=events,
        is_declared_planned=payload.is_declared_planned,
        declared_hours_in_advance=payload.declared_hours_in_advance,
    )
    return {
        "base_score": assess_layer2(req).risk_score,
        "counterfactuals": counterfactual_explanations(req),
    }


@app.post("/api/risk-evolution")
def api_risk_evolution(payload: Layer2Payload) -> list[dict[str, Any]]:
    """Return chronological risk evolution step-by-step."""
    ordered = sorted(payload.events, key=lambda e: e.hours_ago, reverse=True)
    steps = []
    prev_score = 0
    acc: list[SequenceEvent] = []
    for ev in ordered:
        acc.append(SequenceEvent(**ev.model_dump()))
        res = assess_layer2(
            Layer2Request(
                events=acc,
                is_declared_planned=payload.is_declared_planned,
                declared_hours_in_advance=payload.declared_hours_in_advance,
            )
        )
        steps.append(
            {
                "event_type": ev.event_type,
                "hours_ago": ev.hours_ago,
                "previous_score": prev_score,
                "updated_score": res.risk_score,
                "triggered_conditions": res.triggered_conditions,
                "recommended_action": res.recommended_action,
            }
        )
        prev_score = res.risk_score
    return steps


Base.metadata.create_all(bind=engine)


@app.get("/api/bank-feed")
def get_simulated_bank_feed(user: AuthUser = Depends(get_current_user)) -> dict[str, Any]:
    if not DEMO_MODE:
        raise HTTPException(status_code=404, detail="Bank feed demo disabled")
    events = simulated_bank_feed.get(user.uid, [])
    return {"loaded": len(events), "events": events}


@app.post("/api/bank-feed/load-coercion")
def load_simulated_bank_feed(user: AuthUser = Depends(require_role("admin"))) -> dict[str, Any]:
    """Load 4 simulated bank events (72h coercion prep) on the server for the current user."""
    if not DEMO_MODE:
        raise HTTPException(status_code=404, detail="Bank feed demo disabled")
    events = [
        {"event_type": "FD_LIQUIDATION", "hours_ago": 36},
        {"event_type": "NEW_BENEFICIARY", "hours_ago": 24},
        {"event_type": "LIMIT_INCREASE", "hours_ago": 12},
        {"event_type": "SAFETY_RULE_DISABLED", "hours_ago": 2},
    ]
    simulated_bank_feed[user.uid] = events
    return {"loaded": len(events), "events": events}


@app.post("/api/bank-feed/clear")
def clear_simulated_bank_feed(user: AuthUser = Depends(require_role("admin"))) -> dict[str, Any]:
    if not DEMO_MODE:
        raise HTTPException(status_code=404, detail="Bank feed demo disabled")
    simulated_bank_feed[user.uid] = []
    return {"loaded": 0, "events": []}


class PaymentCheckPayload(Layer1Payload):
    request_message: str = Field(default="", max_length=2000)
    invoice_payee: str = Field(default="", max_length=100)
    scan_evidence_ids: list[str] = Field(default_factory=list, max_length=20)


@app.post("/api/checks")
def create_payment_check(
    payload: PaymentCheckPayload,
    request: Request,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    """Run a local evidence check; scores and bank events are heuristic/demo inputs."""
    uid = "anon"
    loopback = bool(request.client and request.client.host in {"127.0.0.1", "::1", "localhost"})
    if authorization:
        uid = get_current_user(authorization).uid
    saved_scan_records: list[ScamScanEvidenceRow] = []
    if payload.scan_evidence_ids:
        if uid == "anon":
            raise HTTPException(status_code=401, detail="Sign in to attach saved scan evidence")
        user = get_current_user(authorization)
        if user.role not in ("payer", "admin"):
            raise HTTPException(status_code=403, detail="A REKHA payer account is required")
        if not V2Flags.from_env().multimodal_scanner:
            raise HTTPException(status_code=404, detail="Multimodal scanner is disabled")
        ids = list(dict.fromkeys(payload.scan_evidence_ids))
        with SessionLocal() as db:
            saved_scan_records = (db.query(ScamScanEvidenceRow).filter(
                ScamScanEvidenceRow.owner_uid == uid,
                ScamScanEvidenceRow.scan_id.in_(ids),
            ).all())
        if len(saved_scan_records) != len(ids):
            raise HTTPException(status_code=404, detail="One or more saved scan observations were not found")
    profile_context = _unavailable_profile_context("signed_out", "Sign in and enable personal profile features to use saved statement history.")
    profile_baseline = None
    if uid != "anon" and loopback and V2Flags.from_env().payment_insights:
        user = get_current_user(authorization)
        if user.role not in ("payer", "admin"):
            raise HTTPException(status_code=403, detail="A REKHA payer account is required for personal history assessment")
        profile = retrieve_profile(uid)
        if profile:
            # This flow has a UPI destination but no trusted recipient-name
            # mapping, so statement recipient familiarity remains unavailable.
            profile_context, profile_baseline = profile_assessment_context(profile)
        else:
            profile_context = _unavailable_profile_context("missing", "No saved statement profile was available to this assessment.")
    elif not loopback:
        profile_context = _unavailable_profile_context("local_only", "Personal statement profile access is restricted to the local application.")
    elif not V2Flags.from_env().payment_insights:
        profile_context = _unavailable_profile_context("disabled", "Personal profile assessment is disabled by feature flags.")

    l1_data = payload.model_dump(exclude={"told_keep_secret", "asked_screen_share", "sequence_events", "lang", "request_message", "invoice_payee", "user_median_amount", "is_new_beneficiary", "scan_evidence_ids"})
    # Prior REKHA checks are not proof that a payment was completed. Only an
    # exact owner-scoped statement recipient match informs familiarity.
    l1_data["user_median_amount"] = profile_baseline
    l1_data["is_new_beneficiary"] = bool(payload.is_new_beneficiary)
    try:
        res = assess_layer1(Layer1Request(**l1_data))
    except ValueError as problem:
        raise HTTPException(status_code=422, detail=str(problem)) from problem
    amount_minor = int((Decimal(str(res.amount)) * 100).quantize(Decimal("1")))
    payee_history_used = profile_context.get("recipient_history", {}).get("status") == "observed"
    final_score, final_level = res.risk_score, res.risk_level
    user_feed = simulated_bank_feed.get(uid, [])
    feed_events = [SequenceEvent(**e) for e in user_feed] + [
        SequenceEvent(**e.model_dump()) for e in payload.sequence_events
    ]
    l2_events: list[str] = []
    if feed_events:
        l2 = assess_layer2(Layer2Request(events=feed_events))
        final_score, final_level, _ = fuse_layers(res.risk_score, l2.risk_score)
        l2_events = l2.triggered_events
    self_reported_yes = any(
        [payload.active_unknown_call, payload.told_keep_secret, payload.asked_screen_share]
    )
    direct_safety_warning = any(
        condition.startswith(("SUSPICIOUS_COLLECT", "HIGH_RISK_BENEFICIARY", "RISKY_QR"))
        for condition in res.triggered_conditions
    )
    dont_pay_yet = (final_level != "LOW") or self_reported_yes or direct_safety_warning
    current_upi_lower = (res.payee_upi_id or "").strip().lower()
    report_count = len({report["reporter_key"] for report in recent_destination_reports(current_upi_lower)
                        if current_upi_lower and report["reporter_key"]})
    try:
        context = payment_context(payload.request_message, payload.invoice_payee, res.payee_upi_id,
                                  res.transaction_type, payload.qr_link)
    except ValueError as problem:
        raise HTTPException(422, str(problem)) from problem
    message_hits = scam_message_hits(payload.request_message)
    message_signal = bool(message_hits) and "PAYMENT_DIRECTION_MISMATCH" not in context
    if report_count >= 2 or context:
        dont_pay_yet = True
    if message_signal:
        dont_pay_yet = True
    check_id = f"chk_{uuid.uuid4().hex[:8]}"
    check_owners[check_id] = uid

    with SessionLocal() as db:
        row = PaymentCheckRow(
            check_id=check_id,
            payee_upi_id=res.payee_upi_id,
            amount=int(res.amount),
            amount_minor=amount_minor,
            transaction_type=res.transaction_type,
            risk_score=final_score,
            risk_level=final_level,
            dont_pay_yet=1 if dont_pay_yet else 0,
            explanation=res.explanation,
            guardian_asked=0,
            guardian_reply=None,
        )
        db.add(row)
        db.commit()
        created_at_iso = (
            row.created_at.isoformat() + "Z"
            if row.created_at and row.created_at.tzinfo is None
            else (row.created_at.isoformat() if row.created_at else None)
        )

    code_map = {
        "SUSPICIOUS_COLLECT": "SUSPICIOUS_COLLECT",
        "HIGH_RISK_BENEFICIARY": "WATCHLIST_PAYEE",
        "NEW_BENEFICIARY": "NEW_PAYEE",
        "RISKY_QR": "RISKY_QR",
        "UNUSUAL_AMOUNT": "HIGH_AMOUNT",
        "SUSPICIOUS_FREQUENCY": "HIGH_FREQUENCY",
    }
    reason_codes = [
        code
        for prefix, code in code_map.items()
        if any(c.startswith(prefix) for c in res.triggered_conditions)
    ]
    for ev in l2_events:
        if ev not in reason_codes:
            reason_codes.append(ev)
    if payload.active_unknown_call and "ACTIVE_CALL" not in reason_codes:
        reason_codes.append("ACTIVE_CALL")
    if payload.told_keep_secret and "TOLD_KEEP_SECRET" not in reason_codes:
        reason_codes.append("TOLD_KEEP_SECRET")
    if payload.asked_screen_share and "ASKED_SCREEN_SHARE" not in reason_codes:
        reason_codes.append("ASKED_SCREEN_SHARE")
    if report_count >= 2 and "COMMUNITY_FLAGGED" not in reason_codes:
        reason_codes.append("COMMUNITY_FLAGGED")

    reason_codes.extend(context)
    if message_signal:
        reason_codes.append("SUSPICIOUS_MESSAGE_LANGUAGE")
    bank_types = {
        event.event_type for event in feed_events[:len(user_feed)]
        if 0 <= event.hours_ago < 72
    }
    evidence = [
        {"code": code, **context.get(code, {}),
         **({"matched_signals": message_hits} if code == "SUSPICIOUS_MESSAGE_LANGUAGE" else {}),
         "source": (
            "simulated_bank_feed" if code in bank_types
            else "submitted_event" if code in l2_events
            else "submitted_comparison" if code in context
            else "submitted_message" if code == "SUSPICIOUS_MESSAGE_LANGUAGE"
            else "community_report" if code == "COMMUNITY_FLAGGED"
            else "sandbox_watchlist" if code in {"WATCHLIST_PAYEE", "RISKY_QR"}
            else "user_report" if code in {"ACTIVE_CALL", "TOLD_KEEP_SECRET", "ASKED_SCREEN_SHARE"}
            else "payment_input"
        )}
        for code in reason_codes
    ]
    saved_scan_evidence = []
    for scan_row in saved_scan_records:
        scan_record = _scan_evidence_dict(scan_row)
        saved_scan_evidence.append(scan_record)
        for code in scan_record["indicator_codes"]:
            evidence.append({
                "code": code,
                "source": "customer_saved_scan",
                "observation_id": scan_row.scan_id,
                "observed_at": scan_record["created_at"],
                "what": "Customer attached a saved scan observation. The submitted content and sender remain unverified.",
            })
    amount_minor = int((Decimal(str(res.amount)) * 100).quantize(Decimal("1")))
    p95_minor = profile_context.get("historical_p95_minor")
    historical_outlier = (profile_context.get("status") == "available"
                          and isinstance(p95_minor, int) and p95_minor > 0
                          and amount_minor > p95_minor)
    if historical_outlier:
        evidence.append({"code": "HISTORICAL_P95_AMOUNT", "source": "statement_profile",
                         "current_amount_minor": amount_minor, "historical_p95_minor": p95_minor})
    verification = None
    if dont_pay_yet:
        if "PAYMENT_DIRECTION_MISMATCH" in context:
            verification = "collect" if res.transaction_type == "COLLECT_REQUEST" else "refund_qr"
        elif "INVOICE_PAYEE_MISMATCH" in context:
            verification = "invoice"
        elif res.transaction_type == "COLLECT_REQUEST":
            verification = "collect"
        elif self_reported_yes or message_signal:
            verification = "contact"
        elif l2_events:
            verification = "bank"
        else:
            verification = "recipient"

    ledger.append(
        "PAYMENT_CHECK",
        {
            "check_id": check_id,
            "risk_score": final_score,
            "risk_level": final_level,
            "dont_pay_yet": dont_pay_yet,
            "reason_codes": reason_codes,
            "statement_profile_used": profile_context.get("used_for_amount_baseline", False),
            "recipient_history_observed": payee_history_used,
            "lang": payload.lang,
        },
    )

    assessment_context = {
        "score_basis": "rule_based_heuristic_not_probability",
        "profile": profile_context,
        "saved_scan_evidence": saved_scan_evidence,
        "observed_sources": [
            *(["payment input"]),
            *(["submitted message or invoice comparison"] if context else []),
            *(["submitted message"] if message_hits else []),
            *(["simulated bank events"] if bank_types else []),
            *(["customer answers"] if self_reported_yes else []),
            *(["saved statement profile"] if profile_context.get("status") == "available" else []),
        ],
        "missing_inputs": [
            *([] if bank_types else ["No simulated bank event feed was available."]),
            "No live bank authorization, device telemetry, or external recipient verification is available.",
        ],
        "historical_p95_outlier": historical_outlier,
        "direct_safety_warning": direct_safety_warning or message_signal,
        "next_action": (verification or "No warning signs were detected by the configured rules; verify the recipient and payment details yourself."),
    }
    flags = V2Flags.from_env()
    if flags.hybrid_assessment:
        scam_inputs = []
        if payload.request_message.strip():
            scam_inputs.append("submitted_message")
        if payload.qr_link:
            scam_inputs.append("qr_intent")
        if payload.invoice_payee:
            scam_inputs.append("invoice_comparison")
        if self_reported_yes:
            scam_inputs.append("customer_safety_answers")
        if report_count:
            scam_inputs.append("community_reports")
        if saved_scan_evidence:
            scam_inputs.append("saved_scan_observation")
        assessment_context["hybrid_assessment"] = build_assessment_envelope(
            assessment_id=check_id,
            transaction_domain="upi_payment",
            amount_minor=amount_minor,
            transaction_type=res.transaction_type,
            profile=profile_context,
            temporal_available=bool(feed_events),
            scam_inputs=scam_inputs,
            evidence=evidence,
            hybrid_enabled=flags.hybrid_assessment,
            model_enabled=flags.model_inference,
            available_model_features={"amount_minor", "transaction_type", "recipient_identifier"},
        )

    return {
        "check_id": check_id,
        "created_at": created_at_iso,
        "payee_upi_id": res.payee_upi_id,
        "amount": res.amount,
        "transaction_type": res.transaction_type,
        "risk_score": final_score,
        "risk_level": final_level,
        "dont_pay_yet": dont_pay_yet,
        "evidence": evidence,
        "bank_context": "simulated" if bank_types else "unavailable",
        "verification": verification,
        "risk_factors": res.risk_factors,
        "reason_codes": reason_codes,
        "payee_history_used": payee_history_used,
        "user_median_amount": float(profile_baseline) if profile_baseline is not None else None,
        "is_new_beneficiary": bool(l1_data.get("is_new_beneficiary", True)),
        "explanation": res.explanation,
        "assessment_context": assessment_context,
        "guardian_asked": False,
        "guardian_reply": None,
    }


@app.get("/api/checks")
def list_payment_checks(user: AuthUser = Depends(get_current_user)) -> list[dict[str, Any]]:
    with SessionLocal() as db:
        rows = db.query(PaymentCheckRow).order_by(PaymentCheckRow.id.desc()).limit(50).all()
        if user.role not in ("admin", "bank_reviewer"):
            rows = [r for r in rows if check_owners.get(r.check_id) == user.uid]
        return [
            {
                "check_id": r.check_id,
                "created_at": (
                    r.created_at.isoformat() + "Z"
                    if r.created_at and r.created_at.tzinfo is None
                    else (r.created_at.isoformat() if r.created_at else None)
                ),
                "payee_upi_id": r.payee_upi_id,
                "amount": (r.amount_minor / 100) if r.amount_minor is not None else r.amount,
                "amount_minor": r.amount_minor,
                "transaction_type": r.transaction_type,
                "risk_score": r.risk_score,
                "risk_level": r.risk_level,
                "dont_pay_yet": bool(r.dont_pay_yet),
                "explanation": r.explanation,
                "guardian_asked": bool(r.guardian_asked),
                "guardian_reply": r.guardian_reply,
            }
            for r in rows
        ]


@app.post("/api/guardian/ask/{check_id}")
def guardian_ask(check_id: str) -> dict[str, Any]:
    with SessionLocal() as db:
        row = db.query(PaymentCheckRow).filter(PaymentCheckRow.check_id == check_id).first()
        if not row:
            raise HTTPException(status_code=404, detail="Check not found")
        row.guardian_asked = 1
        db.commit()
    return {"check_id": check_id, "guardian_asked": True}


class GuardianReplyPayload(BaseModel):
    reply: str  # "DONT_PAY" or "LOOKS_OK"
    note: str = ""


@app.post("/api/guardian/reply/{check_id}")
def guardian_reply(
    check_id: str,
    payload: GuardianReplyPayload,
    user: AuthUser = Depends(require_role("guardian", "admin")),
) -> dict[str, Any]:
    with SessionLocal() as db:
        row = db.query(PaymentCheckRow).filter(PaymentCheckRow.check_id == check_id).first()
        if not row:
            raise HTTPException(status_code=404, detail="Check not found")
        row.guardian_asked = 1
        row.guardian_reply = {"reply": payload.reply, "note": payload.note}
        db.commit()
        ledger.append("GUARDIAN_REPLY", {"check_id": check_id, "reply": payload.reply})
        return {"check_id": check_id, "guardian_asked": True, "guardian_reply": row.guardian_reply}


@app.get("/api/timeline/{scenario_key}")
def api_timeline(scenario_key: str) -> list[dict[str, Any]]:
    """Compute Day 1-4 Layer 2 risk timeline from the real engine (no hardcoded scores)."""
    schedules: dict[str, list[tuple[int, SequenceEventType]]] = {
        "demo1_fake_collect": [(1, "NEW_BENEFICIARY")],
        "demo2_digital_arrest": [
            (1, "FD_LIQUIDATION"),
            (2, "NEW_BENEFICIARY"),
            (2, "LIMIT_INCREASE"),
            (2, "SAFETY_RULE_DISABLED"),
            (3, "SMALL_TRANSFERS"),
            (4, "LARGE_FIRST_TRANSFER"),
        ],
    }
    sched = schedules.get(scenario_key, schedules["demo2_digital_arrest"])
    out = []
    for day in (1, 2, 3, 4):
        events = [SequenceEvent(event_type=ev, hours_ago=(day - d) * 24.0) for d, ev in sched if d <= day]
        res = assess_layer2(Layer2Request(events=events))
        out.append({"day": f"Day {day}", "score": res.risk_score, "level": res.risk_level, "events": res.triggered_events})
    return out


@app.websocket("/ws/alerts/{user_id}")
async def websocket_alerts(websocket: WebSocket, user_id: str) -> None:
    await websocket.accept()
    ws_connections.setdefault(user_id, []).append(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_connections.get(user_id, []).remove(websocket)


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
