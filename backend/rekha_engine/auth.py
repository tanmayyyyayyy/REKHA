"""Authentication, RBAC, and ownership checks (Firebase Auth + sandbox JWT)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import time
from dataclasses import dataclass
from typing import Literal

from fastapi import Depends, Header, HTTPException

Role = Literal["payer", "guardian", "bank_reviewer", "admin"]
AUTH_SECRET = os.getenv("REKHA_AUTH_SECRET", "rekha-sandbox-dev-secret-change-in-prod")


@dataclass
class AuthUser:
    uid: str
    role: Role
    email: str = ""


def hash_password(password: str, salt: str | None = None) -> str:
    salt = salt or os.urandom(16).hex()
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 100_000).hex()
    return f"{salt}${digest}"


def verify_password(password: str, stored: str) -> bool:
    if "$" not in stored:
        return False
    salt, expected = stored.split("$", 1)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 100_000).hex()
    return hmac.compare_digest(digest, expected)


def revoke_token(token: str) -> None:
    from .db import RevokedTokenRow, SessionLocal

    th = hashlib.sha256(token.encode()).hexdigest()
    with SessionLocal() as db:
        if not db.query(RevokedTokenRow).filter(RevokedTokenRow.token_hash == th).first():
            db.add(RevokedTokenRow(token_hash=th))
            db.commit()


def is_token_revoked(token: str) -> bool:
    from .db import RevokedTokenRow, SessionLocal

    th = hashlib.sha256(token.encode()).hexdigest()
    with SessionLocal() as db:
        return db.query(RevokedTokenRow).filter(RevokedTokenRow.token_hash == th).first() is not None


def create_sandbox_token(uid: str, role: Role, email: str = "", expires_seconds: int = 3600) -> str:
    """Create a signed sandbox token with expiry and unique jti."""
    payload = json.dumps(
        {
            "uid": uid,
            "role": role,
            "email": email,
            "exp": int(time.time()) + expires_seconds,
            "jti": os.urandom(8).hex(),
        },
        separators=(",", ":"),
    )
    b64 = base64.urlsafe_b64encode(payload.encode()).decode().rstrip("=")
    sig = hmac.new(AUTH_SECRET.encode(), b64.encode(), hashlib.sha256).hexdigest()
    return f"sandbox.{b64}.{sig}"


def verify_token(token: str) -> AuthUser:
    if is_token_revoked(token):
        raise HTTPException(status_code=401, detail="Token revoked")
    if token.startswith("sandbox."):
        parts = token.split(".")
        if len(parts) != 3:
            raise HTTPException(status_code=401, detail="Invalid sandbox token format")
        _, b64, sig = parts
        expected = hmac.new(AUTH_SECRET.encode(), b64.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            raise HTTPException(status_code=401, detail="Invalid token signature")
        padded = b64 + "=" * (-len(b64) % 4)
        data = json.loads(base64.urlsafe_b64decode(padded).decode())
        if "exp" in data and int(time.time()) > int(data["exp"]):
            raise HTTPException(status_code=401, detail="Token expired")
        return AuthUser(uid=data["uid"], role=data["role"], email=data.get("email", ""))
    raise HTTPException(status_code=401, detail="Unsupported or invalid auth token")


def get_current_user(authorization: str | None = Header(default=None)) -> AuthUser:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer token")
    return verify_token(authorization.removeprefix("Bearer ").strip())


def require_role(*allowed: Role):
    def _checker(user: AuthUser = Depends(get_current_user)) -> AuthUser:
        if user.role not in allowed and user.role != "admin":
            raise HTTPException(status_code=403, detail=f"Requires role: {', '.join(allowed)}")
        return user

    return _checker


def pseudonymize_uid(uid: str) -> str:
    """One-way pseudonymous ID for the Duty-of-Care Ledger (no PII in clear)."""
    return hashlib.sha256(f"rekha-pseudo:{uid}".encode()).hexdigest()[:16]

