"""Authenticated local APIs for customer-owned financial profile summaries."""
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field

from .auth import AuthUser, require_role
from .financial_analytics import AnalyticsRequest
from .financial_profile import delete_profiles, recipient_insights, retrieve_profile, save_profile
from .v2_flags import V2Flags

router = APIRouter(prefix="/api/financial-profile", tags=["personal financial profile"])


class RecipientInsightRequest(BaseModel):
    recipient: Annotated[str, Field(min_length=1, max_length=160)]


def require_loopback(request: Request) -> None:
    if not request.client or request.client.host not in {"127.0.0.1", "::1", "localhost"}:
        raise HTTPException(status_code=403, detail="Financial profile is available on the local backend only")


def require_profile_feature(request: Request) -> None:
    require_loopback(request)
    if not V2Flags.from_env().financial_profile:
        raise HTTPException(status_code=404, detail="Financial profile is disabled")


def require_payment_insights(request: Request) -> None:
    require_profile_feature(request)
    if not V2Flags.from_env().payment_insights:
        raise HTTPException(status_code=404, detail="Payment insights are disabled")


@router.post("/generate")
def generate_profile(payload: AnalyticsRequest, request: Request,
                     user: AuthUser = Depends(require_role("payer"))):
    require_profile_feature(request)
    return save_profile(user.uid, payload)


@router.post("/refresh")
def refresh_profile(payload: AnalyticsRequest, request: Request,
                    user: AuthUser = Depends(require_role("payer"))):
    require_profile_feature(request)
    return save_profile(user.uid, payload)


@router.get("")
def get_profile(request: Request, version: int | None = Query(default=None, ge=1),
                user: AuthUser = Depends(require_role("payer"))):
    require_profile_feature(request)
    profile = retrieve_profile(user.uid, version)
    if profile is None:
        raise HTTPException(status_code=404, detail="Financial profile not found")
    return profile


@router.get("/payment-insights-status")
def payment_insights_status(request: Request, user: AuthUser = Depends(require_role("payer"))):
    require_loopback(request)
    return {"enabled": V2Flags.from_env().payment_insights}


@router.post("/recipient-insights")
def get_recipient_insights(payload: RecipientInsightRequest, request: Request,
                           user: AuthUser = Depends(require_role("payer"))):
    require_payment_insights(request)
    return recipient_insights(user.uid, payload.recipient)


@router.delete("")
def remove_profiles(request: Request, user: AuthUser = Depends(require_role("payer"))):
    require_profile_feature(request)
    return {"deleted_versions": delete_profiles(user.uid)}
