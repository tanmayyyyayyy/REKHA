"""Disabled-by-default switches for future REKHA 2.0 integration points."""

import os
from dataclasses import dataclass
from typing import Mapping


@dataclass(frozen=True)
class V2Flags:
    enabled: bool = False
    statement_import: bool = False
    personal_guardian: bool = False
    multimodal_scanner: bool = False
    recovery_centre: bool = False
    financial_analytics: bool = False
    financial_profile: bool = False
    payment_insights: bool = False
    hybrid_assessment: bool = False
    model_inference: bool = False

    @classmethod
    def from_env(cls, environ: Mapping[str, str] | None = None) -> "V2Flags":
        settings = os.environ if environ is None else environ

        def enabled(name: str) -> bool:
            return settings.get("REKHA_V2_" + name, "").strip().lower() in {"true", "1"}

        active = enabled("ENABLED")
        return cls(
            enabled=active,
            statement_import=active and enabled("STATEMENT_IMPORT"),
            personal_guardian=active and enabled("STATEMENT_IMPORT") and enabled("PERSONAL_GUARDIAN"),
            multimodal_scanner=active and enabled("MULTIMODAL_SCANNER"),
            recovery_centre=active and enabled("RECOVERY_CENTRE"),
            financial_analytics=active and enabled("STATEMENT_IMPORT") and enabled("FINANCIAL_ANALYTICS"),
            financial_profile=active and enabled("STATEMENT_IMPORT") and enabled("FINANCIAL_PROFILE"),
            payment_insights=active and enabled("STATEMENT_IMPORT") and enabled("FINANCIAL_PROFILE") and enabled("PAYMENT_INSIGHTS"),
            hybrid_assessment=active and enabled("HYBRID_ASSESSMENT"),
            model_inference=active and enabled("HYBRID_ASSESSMENT") and enabled("MODEL_INFERENCE"),
        )
