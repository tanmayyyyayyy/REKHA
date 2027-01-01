"""Phase 0 contracts. No API or persistence bindings."""

from datetime import date, datetime, timezone
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator


OpaqueId = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{8,64}$")]
Paise = Annotated[int, Field(strict=True, ge=0, le=9_007_199_254_740_991)]
PositivePaise = Annotated[int, Field(strict=True, gt=0, le=9_007_199_254_740_991)]
Score = Annotated[int, Field(strict=True, ge=0, le=100)]
Count = Annotated[int, Field(strict=True, ge=0, le=10_000_000)]
Provenance = Literal["statement", "user_input", "synthetic", "authorised_provider"]
Confidence = Literal["unavailable", "limited", "sufficient"]
RuleCode = Annotated[str, Field(pattern=r"^[A-Z][A-Z0-9_]{1,63}$")]


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    schema_version: Literal["2.0"] = "2.0"


class Transaction(Contract):
    transaction_id: OpaqueId
    subject_ref: OpaqueId
    booked_date: date
    occurred_at: AwareDatetime | None = None
    amount_minor: PositivePaise
    currency: Literal["INR"] = "INR"
    direction: Literal["debit", "credit"]
    recipient_ref: OpaqueId | None = None
    source: Provenance

    @model_validator(mode="after")
    def utc_time(self):
        if self.occurred_at:
            self.occurred_at = self.occurred_at.astimezone(timezone.utc)
        return self


class Evidence(Contract):
    evidence_id: OpaqueId
    subject_ref: OpaqueId
    transaction_id: OpaqueId | None = None
    kind: Literal["transaction", "bank_event", "message", "qr", "invoice", "url", "screenshot", "report"]
    source: Provenance
    indicator: RuleCode
    verification: Literal["unverified", "reviewed", "provider_verified"] = "unverified"

    @model_validator(mode="after")
    def verified_source(self):
        if self.verification == "provider_verified" and self.source != "authorised_provider":
            raise ValueError("Provider verification requires authorised provider provenance")
        return self


class BehaviourProfile(Contract):
    profile_id: OpaqueId
    subject_ref: OpaqueId
    window_start: date
    window_end: date
    debit_count: Count
    typical_debit_minor: Paise | None = None
    debit_p95_minor: Paise | None = None
    median_absolute_deviation_minor: Paise | None = None
    typical_daily_debit_count: Count | None = None
    familiar_recipient_refs: Annotated[list[OpaqueId], Field(max_length=1000)] = Field(default_factory=list)
    recurring_recipient_refs: Annotated[list[OpaqueId], Field(max_length=1000)] = Field(default_factory=list)
    confidence: Confidence
    source: Provenance

    @model_validator(mode="after")
    def validate_window(self):
        if self.window_start > self.window_end:
            raise ValueError("Profile start must be on or before its end")
        if self.debit_p95_minor is not None and self.typical_debit_minor is not None:
            if self.debit_p95_minor < self.typical_debit_minor:
                raise ValueError("95th percentile must not fall below the median")
        return self


class RiskIndicator(Contract):
    code: RuleCode
    layer: Literal["payment", "temporal", "behaviour", "context"]
    evidence_refs: Annotated[list[OpaqueId], Field(max_length=50)] = Field(default_factory=list)


class RiskAssessment(Contract):
    assessment_id: OpaqueId
    transaction_id: OpaqueId
    subject_ref: OpaqueId
    evaluated_at: AwareDatetime
    engine_version: Annotated[str, Field(pattern=r"^[A-Za-z0-9_.-]{1,40}$")]
    decision: Literal["ALLOW", "WARN", "HOLD"]
    score: Score
    payment_score: Score | None = None
    temporal_score: Score | None = None
    profile_ref: OpaqueId | None = None
    confidence: Confidence
    indicators: Annotated[list[RiskIndicator], Field(max_length=100)] = Field(default_factory=list)
    missing_signals: Annotated[list[RuleCode], Field(max_length=30)] = Field(default_factory=list)
    simulated: Literal[True] = True

    @model_validator(mode="after")
    def utc_time(self):
        self.evaluated_at = self.evaluated_at.astimezone(timezone.utc)
        return self
