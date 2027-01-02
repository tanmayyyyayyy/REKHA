import json
from datetime import timezone

import pytest
from pydantic import ValidationError

from rekha_engine.v2_flags import V2Flags
from rekha_engine.v2_schemas import BehaviourProfile, Evidence, RiskAssessment, Transaction
from scripts.export_v2_schemas import ROOT, schema_bundle


def test_disabled_flags_and_dependencies():
    assert V2Flags.from_env({}) == V2Flags()
    assert V2Flags.from_env({"REKHA_V2_ENABLED": "oops", "REKHA_V2_STATEMENT_IMPORT": "true"}) == V2Flags()
    assert not V2Flags.from_env({"REKHA_V2_ENABLED": "true", "REKHA_V2_PERSONAL_GUARDIAN": "true"}).personal_guardian
    flags = V2Flags.from_env({
        "REKHA_V2_ENABLED": "true", "REKHA_V2_STATEMENT_IMPORT": "1",
        "REKHA_V2_PERSONAL_GUARDIAN": "true",
    })
    assert flags.statement_import and flags.personal_guardian
    assert not flags.multimodal_scanner and not flags.recovery_centre


def test_financial_analytics_requires_v2_and_statement_import():
    flags = V2Flags.from_env({"REKHA_V2_ENABLED": "true", "REKHA_V2_STATEMENT_IMPORT": "true",
                              "REKHA_V2_FINANCIAL_ANALYTICS": "true"})
    assert flags.financial_analytics
    assert not V2Flags.from_env({"REKHA_V2_FINANCIAL_ANALYTICS": "true"}).financial_analytics


def test_multimodal_scanner_requires_master_flag():
    assert not V2Flags.from_env({"REKHA_V2_MULTIMODAL_SCANNER": "true"}).multimodal_scanner
    flags = V2Flags.from_env({"REKHA_V2_ENABLED": "true", "REKHA_V2_MULTIMODAL_SCANNER": "true"})
    assert flags.multimodal_scanner


def test_financial_profile_requires_its_flag_and_statement_import():
    flags = V2Flags.from_env({"REKHA_V2_ENABLED": "true", "REKHA_V2_STATEMENT_IMPORT": "true",
                              "REKHA_V2_FINANCIAL_PROFILE": "true", "REKHA_V2_PAYMENT_INSIGHTS": "true"})
    assert flags.financial_profile
    assert flags.payment_insights
    assert not V2Flags.from_env({"REKHA_V2_FINANCIAL_PROFILE": "true"}).financial_profile
    assert not V2Flags.from_env({"REKHA_V2_ENABLED": "true", "REKHA_V2_STATEMENT_IMPORT": "true",
                                 "REKHA_V2_PAYMENT_INSIGHTS": "true"}).payment_insights


def test_transaction_money_and_optional_timestamp():
    payload = {
        "transaction_id": "txn_demo01", "subject_ref": "sub_demo01",
        "booked_date": "2026-04-11", "amount_minor": 35100, "direction": "debit", "source": "statement",
    }
    assert Transaction.model_validate(payload).occurred_at is None
    tx = Transaction.model_validate({**payload, "occurred_at": "2026-04-11T20:00:00+05:30"})
    assert tx.occurred_at.tzinfo == timezone.utc
    for change in ({"amount_minor": 351.0}, {"amount_minor": 0}, {"currency": "USD"},
                   {"occurred_at": "2026-04-11T20:00:00"}, {"raw_statement": "unexpected"}):
        with pytest.raises(ValidationError):
            Transaction.model_validate({**payload, **change})


def test_profile_evidence_and_simulated_assessment():
    profile = {
        "profile_id": "profile_01", "subject_ref": "sub_demo01",
        "window_start": "2025-04-12", "window_end": "2026-04-11",
        "debit_count": 0, "confidence": "unavailable", "source": "statement",
    }
    assert BehaviourProfile.model_validate(profile).typical_debit_minor is None
    with pytest.raises(ValidationError):
        BehaviourProfile.model_validate({**profile, "window_start": "2027-04-12"})
    evidence = {
        "evidence_id": "evidence01", "subject_ref": "sub_demo01", "kind": "message",
        "source": "user_input", "indicator": "REFUND_MISMATCH",
    }
    assert Evidence.model_validate(evidence).verification == "unverified"
    with pytest.raises(ValidationError):
        Evidence.model_validate({**evidence, "verification": "provider_verified"})
    assessment = {
        "assessment_id": "risk_demo1", "transaction_id": "txn_demo01", "subject_ref": "sub_demo01",
        "evaluated_at": "2026-04-11T20:00:00Z", "engine_version": "rules-v2",
        "decision": "WARN", "score": 49, "confidence": "limited", "missing_signals": ["NO_PROFILE"],
    }
    assert RiskAssessment.model_validate(assessment).simulated
    for change in ({"score": 101}, {"simulated": False}):
        with pytest.raises(ValidationError):
            RiskAssessment.model_validate({**assessment, **change})


def test_shared_json_schema_artifact_matches_python_contracts():
    artifact = ROOT / "schemas" / "rekha-v2.schema.json"
    assert json.loads(artifact.read_text(encoding="utf-8")) == schema_bundle()
