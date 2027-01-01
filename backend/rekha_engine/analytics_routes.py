"""Opt-in local financial analytics. Statement rows are never persisted here."""
from fastapi import APIRouter, Depends, HTTPException, Request

from .auth import AuthUser, require_role
from .financial_analytics import AnalyticsRequest, calculate
from .v2_flags import V2Flags

router = APIRouter(prefix="/api/financial-analytics", tags=["personal financial analytics"])


@router.post("/calculate")
def calculate_financial_analytics(payload: AnalyticsRequest, request: Request,
                                  user: AuthUser = Depends(require_role("payer"))):
    if not V2Flags.from_env().financial_analytics:
        raise HTTPException(status_code=404, detail="Financial analytics is disabled")
    if not request.client or request.client.host not in {"127.0.0.1", "::1", "localhost"}:
        raise HTTPException(status_code=403, detail="Financial analytics is available on the local backend only")
    return calculate(payload)
