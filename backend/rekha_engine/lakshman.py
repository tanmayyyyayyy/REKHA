"""Fictional, isolated Lakshman Bank accounts used by the local jury demo."""

from copy import deepcopy
from datetime import datetime, timezone
from decimal import Decimal
from threading import Lock
from time import monotonic
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel, Field

from .auth import get_current_user

MAX_PAISE = 100_000_000
Money = Annotated[int, Field(strict=True, gt=0, le=MAX_PAISE)]
SessionHeader = Annotated[str, Header(alias="X-Lakshman-Session")]


class Beneficiary(BaseModel):
    name: str = Field(min_length=1, max_length=80, pattern=r"\S")
    upi_id: str = Field(max_length=100, pattern=r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9.-]+$")


class LimitChange(BaseModel):
    amount_minor: Money


class Transfer(BaseModel):
    beneficiary_id: str = Field(min_length=1, max_length=40)
    amount_minor: Money


class Verification(BaseModel):
    independently_verified: bool = False


def stamp():
    return datetime.now(timezone.utc).isoformat()


def assessment_decision(result):
    if result.get("hold_id") or result["risk_level"] in ("HIGH", "CRITICAL"):
        return "HOLD"
    direct_warning = any(
        condition.startswith(("HIGH_RISK_BENEFICIARY", "RISKY_QR", "SUSPICIOUS_COLLECT"))
        for condition in result.get("layer1", {}).get("triggered_conditions", [])
    )
    if direct_warning:
        return "WARN"
    if result["risk_level"] == "MEDIUM":
        return "WARN"
    return "ALLOW"


def bank_router(demo_enabled, assess, personal_profile=None):
    router = APIRouter(prefix="/api/lakshman", tags=["Lakshman Bank Simulation"])
    sessions = {}
    lock = Lock()

    def require_demo():
        if not demo_enabled():
            raise HTTPException(404, "Lakshman Bank simulation is disabled")

    def find(key):
        require_demo()
        account = sessions.get(key)
        if not account or account["expires"] <= monotonic():
            raise HTTPException(404, "Demo session expired or unavailable")
        return account

    def snapshot(account):
        return deepcopy({key: account[key] for key in ("balance_minor", "limit_minor", "fd_minor",
                                                        "beneficiaries", "statement", "events")})

    def append_event(account, kind, detail):
        account["events"].append({"event_type": kind, "occurred_at": stamp(), "detail": detail})
        account["revision"] += 1

    def statement_entry(account, detail, amount_minor, direction):
        account["statement"].append({"id": uuid4().hex, "occurred_at": stamp(), "detail": detail,
                                     "amount_minor": amount_minor, "direction": direction,
                                     "balance_minor": account["balance_minor"]})

    def check_transfer(account, recipient, amount):
        if not recipient:
            raise HTTPException(404, "Beneficiary unavailable")
        if amount > account["limit_minor"]:
            raise HTTPException(409, "Amount exceeds your current per-transfer limit")
        if amount > account["balance_minor"]:
            raise HTTPException(409, "Insufficient simulated account balance")

    def bind_or_require_owner(account, authorization):
        if not authorization:
            if account.get("owner_uid"):
                raise HTTPException(401, "Sign in to continue this owner-bound demo session")
            return None
        user = get_current_user(authorization)
        if user.role not in ("payer", "admin"):
            raise HTTPException(403, "A REKHA payer account is required for this demo session")
        owner_uid = account.get("owner_uid")
        if owner_uid and owner_uid != user.uid:
            raise HTTPException(403, "This Lakshman demo session is bound to another REKHA customer")
        account["owner_uid"] = user.uid
        return user.uid

    @router.post("/sessions")
    def create(authorization: str | None = Header(default=None)):
        require_demo()
        with lock:
            now = monotonic()
            for key in list(sessions):
                if sessions[key]["expires"] <= now:
                    del sessions[key]
            if len(sessions) >= 128:
                raise HTTPException(429, "Too many open demo accounts")
            key = uuid4().hex
            account = {"expires": now + 3600, "revision": 0,
                       "owner_uid": None,
                       "balance_minor": 7_500_000, "fd_minor": 30_000_000, "limit_minor": 10_000_000,
                       "beneficiaries": {"existing": {"name": "Anaya Sharma", "upi_id": "anaya@demo",
                                                      "introduced_in_demo": False}},
                       "statement": [], "events": [], "reviews": {}}
            if authorization:
                user = get_current_user(authorization)
                if user.role not in ("payer", "admin"):
                    raise HTTPException(403, "A REKHA payer account is required for this demo session")
                account["owner_uid"] = user.uid
            statement_entry(account, "Opening demo balance", account["balance_minor"], "CREDIT")
            sessions[key] = account
            return {"session": key, **snapshot(account)}

    @router.get("/account")
    def read(session: SessionHeader, authorization: str | None = Header(default=None)):
        with lock:
            account = find(session)
            owner_uid = bind_or_require_owner(account, authorization)
            return snapshot(account)

    @router.post("/beneficiaries")
    def add_beneficiary(body: Beneficiary, session: SessionHeader,
                        authorization: str | None = Header(default=None)):
        with lock:
            account = find(session)
            bind_or_require_owner(account, authorization)
            upi_id = body.upi_id.lower()
            if any(item["upi_id"] == upi_id for item in account["beneficiaries"].values()):
                raise HTTPException(409, "This beneficiary already exists")
            if len(account["beneficiaries"]) >= 25:
                raise HTTPException(409, "Demo beneficiary limit reached")
            account["beneficiaries"][uuid4().hex] = {
                "name": body.name.strip(), "upi_id": upi_id, "introduced_in_demo": True}
            append_event(account, "NEW_BENEFICIARY", body.name.strip())
            return snapshot(account)

    @router.post("/limits")
    def change_limit(body: LimitChange, session: SessionHeader,
                     authorization: str | None = Header(default=None)):
        with lock:
            account = find(session)
            bind_or_require_owner(account, authorization)
            if body.amount_minor != account["limit_minor"]:
                before = account["limit_minor"]
                account["limit_minor"] = body.amount_minor
                if body.amount_minor > before:
                    append_event(account, "LIMIT_INCREASE", "Per-transfer limit increased")
                else:
                    account["revision"] += 1
            return snapshot(account)

    @router.post("/deposits/liquidate")
    def liquidate(session: SessionHeader, authorization: str | None = Header(default=None)):
        with lock:
            account = find(session)
            bind_or_require_owner(account, authorization)
            amount = account["fd_minor"]
            if not amount:
                raise HTTPException(409, "The demo fixed deposit has already been liquidated")
            account["balance_minor"] += amount
            account["fd_minor"] = 0
            append_event(account, "FD_LIQUIDATION", "Fixed deposit closed")
            statement_entry(account, "Fixed deposit liquidation", amount, "CREDIT")
            return snapshot(account)

    @router.post("/transfers")
    def review_transfer(body: Transfer, request: Request, session: SessionHeader,
                        authorization: str | None = Header(default=None)):
        with lock:
            account = find(session)
            owner_uid = bind_or_require_owner(account, authorization)
            recipient = account["beneficiaries"].get(body.beneficiary_id)
            check_transfer(account, recipient, body.amount_minor)
            if len(account["reviews"]) >= 100:
                raise HTTPException(429, "Demo assessment limit reached. Start a fresh account.")
            review_id = uuid4().hex
            now = datetime.now(timezone.utc)
            events = [{"event_type": event["event_type"], "hours_ago": hours}
                      for event in account["events"]
                      if 0 <= (hours := (now - datetime.fromisoformat(event["occurred_at"])).total_seconds() / 3600) < 72]
            loopback = bool(request.client and request.client.host in {"127.0.0.1", "::1", "localhost"})
            if owner_uid and personal_profile:
                profile = personal_profile(authorization, loopback, recipient["name"])
            else:
                profile = None
            result = assess({
                "layer1": {"transaction_type": "PAY", "payee_upi_id": recipient["upi_id"],
                           "amount": float(Decimal(body.amount_minor) / 100),
                           "note": "", "is_new_beneficiary": recipient["introduced_in_demo"]},
                "layer2": {"events": events},
                "assessment_id": review_id,
            }, profile)
            # Only completed debits to this newly introduced recipient qualify.
            recent_small_payment = next((
                row for row in reversed(account["statement"])
                if recipient["introduced_in_demo"] and row.get("beneficiary_id") == body.beneficiary_id
                and 0 <= (now - datetime.fromisoformat(row["occurred_at"])).total_seconds() <= 3600
                and row["amount_minor"] <= 100_000
                and body.amount_minor >= max(1_000_000, 10 * row["amount_minor"])
            ), None)
            escalation = ({"previous_amount_minor": recent_small_payment["amount_minor"],
                           "occurred_at": recent_small_payment["occurred_at"]}
                          if recent_small_payment else None)
            decision = assessment_decision(result)
            if escalation and decision == "ALLOW":
                decision = "WARN"
            review = {"review_id": review_id, "beneficiary_id": body.beneficiary_id,
                      "amount_minor": body.amount_minor, "decision": decision, "escalation": escalation,
                      "result": result, "status": "ASSESSED", "revision": account["revision"]}
            account["reviews"][review_id] = review
            return review.copy()

    @router.post("/transfers/{review_id}/confirm")
    def confirm_transfer(review_id: str, body: Verification, request: Request, session: SessionHeader,
                         authorization: str | None = Header(default=None)):
        with lock:
            account = find(session)
            owner_uid = bind_or_require_owner(account, authorization)
            review = account["reviews"].get(review_id)
            if not review:
                raise HTTPException(404, "Transfer review not found")
            if review["status"] == "CONFIRMED":
                return snapshot(account)
            if owner_uid and personal_profile:
                recipient = account["beneficiaries"].get(review["beneficiary_id"])
                loopback = bool(request.client and request.client.host in {"127.0.0.1", "::1", "localhost"})
                current_context = personal_profile(authorization, loopback, recipient["name"] if recipient else None)
                assessed_context = review.get("result", {}).get("assessment_context", {})
                if (current_context.get("version") != assessed_context.get("version")
                        or current_context.get("status") != assessed_context.get("status")
                        or current_context.get("used_for_amount_baseline") != assessed_context.get("used_for_amount_baseline")):
                    raise HTTPException(409, "Your statement profile changed. Run a fresh REKHA check before confirming.")
            if review["revision"] != account["revision"]:
                raise HTTPException(409, "Account activity changed. Run a fresh REKHA check.")
            if review["decision"] == "HOLD":
                raise HTTPException(409, "REKHA held the simulated transfer for review")
            if review["decision"] == "WARN" and not body.independently_verified:
                raise HTTPException(409, "Independent verification is required")
            recipient = account["beneficiaries"].get(review["beneficiary_id"])
            amount = review["amount_minor"]
            check_transfer(account, recipient, amount)
            account["balance_minor"] -= amount
            account["revision"] += 1
            review["status"] = "CONFIRMED"
            statement_entry(account, "Transfer to " + recipient["name"], amount, "DEBIT")
            account["statement"][-1]["beneficiary_id"] = review["beneficiary_id"]
            return snapshot(account)

    return router
