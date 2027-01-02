"""REKHA 3.11 — Multi-Dataset Intelligence Foundation.

Central registry and read-only validation adapters for all 8 financial crime
intelligence datasets. Never commits large datasets, never silently modifies
source files, and explicitly flags known data-leakage risks.
"""
from __future__ import annotations

import csv
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

LEAKAGE_SENSITIVE_COLUMNS: dict[str, set[str]] = {
    "paysim": {"orig_balance_delta", "dest_balance_delta", "orig_drained", "newbalanceOrig", "newbalanceDest"},
}

DATASET_REGISTRY: dict[str, dict[str, Any]] = {
    "paysim": {
        "dataset_id": "paysim",
        "dataset_name": "PaySim — Mobile Payment Fraud Detection",
        "source": "https://www.kaggle.com/datasets/ealaxi/paysim1",
        "domain": "mobile_money_fraud",
        "dataset_type": "tabular_csv",
        "expected_features": ["step", "type", "amount", "oldbalanceOrg", "newbalanceOrig", "oldbalanceDest", "newbalanceDest"],
        "target_column": "isFraud",
        "label_mapping": {"0": "legitimate", "1": "fraud"},
        "license_or_usage_restrictions": "CC BY-SA 4.0 (Kaggle)",
        "synthetic_or_real": "synthetic",
        "timestamp_column": "step",
        "downloaded_status": "optional_local",
        "validation_status": "not_validated",
        "dataset_version": "v1",
        "ingestion_timestamp": None,
        "leakage_risk_notes": "Balance-derived columns (orig_balance_delta, orig_drained) encode deterministic simulator rules.",
    },
    "creditcard": {
        "dataset_id": "creditcard",
        "dataset_name": "Credit Card Fraud Detection (ULB)",
        "source": "https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud",
        "domain": "card_fraud",
        "dataset_type": "tabular_csv",
        "expected_features": ["Time", "Amount", "V1", "V2", "V3"],
        "target_column": "Class",
        "label_mapping": {"0": "legitimate", "1": "fraud"},
        "license_or_usage_restrictions": "DbCL v1.0 (Kaggle)",
        "synthetic_or_real": "anonymised_real",
        "timestamp_column": "Time",
        "downloaded_status": "not_downloaded",
        "validation_status": "not_validated",
        "dataset_version": "v1",
        "ingestion_timestamp": None,
        "leakage_risk_notes": "PCA-transformed features; use temporal split on Time.",
    },
    "ieee_cis": {
        "dataset_id": "ieee_cis",
        "dataset_name": "IEEE-CIS Fraud Detection",
        "source": "https://www.kaggle.com/competitions/ieee-fraud-detection/data",
        "domain": "ecommerce_fraud",
        "dataset_type": "tabular_csv",
        "expected_features": ["TransactionID", "TransactionDT", "TransactionAmt", "ProductCD"],
        "target_column": "isFraud",
        "label_mapping": {"0": "legitimate", "1": "fraud"},
        "license_or_usage_restrictions": "Kaggle competition rules — accept terms before download",
        "synthetic_or_real": "anonymised_real",
        "timestamp_column": "TransactionDT",
        "downloaded_status": "not_downloaded",
        "validation_status": "not_validated",
        "dataset_version": "v1",
        "ingestion_timestamp": None,
        "leakage_risk_notes": "Strictly split temporally by TransactionDT.",
    },
    "sms_spam_kaggle": {
        "dataset_id": "sms_spam_kaggle",
        "dataset_name": "SMS Spam Collection (Kaggle)",
        "source": "https://www.kaggle.com/datasets/uciml/sms-spam-collection-dataset",
        "domain": "sms_spam_scam",
        "dataset_type": "text_csv",
        "expected_features": ["v1", "v2"],
        "target_column": "v1",
        "label_mapping": {"ham": "legitimate", "spam": "spam"},
        "license_or_usage_restrictions": "CC0 / UCI attribution",
        "synthetic_or_real": "real",
        "timestamp_column": None,
        "downloaded_status": "not_downloaded",
        "validation_status": "not_validated",
        "dataset_version": "v1",
        "ingestion_timestamp": None,
        "leakage_risk_notes": "Check for near-duplicate SMS messages across train/test splits.",
    },
    "sms_spam_uci": {
        "dataset_id": "sms_spam_uci",
        "dataset_name": "UCI SMS Spam Collection",
        "source": "https://archive.ics.uci.edu/dataset/228/sms+spam+collection",
        "domain": "sms_spam_scam",
        "dataset_type": "text_tsv",
        "expected_features": ["label", "message"],
        "target_column": "label",
        "label_mapping": {"ham": "legitimate", "spam": "spam"},
        "license_or_usage_restrictions": "CC BY 4.0 (UCI)",
        "synthetic_or_real": "real",
        "timestamp_column": None,
        "downloaded_status": "not_downloaded",
        "validation_status": "not_validated",
        "dataset_version": "v1",
        "ingestion_timestamp": None,
        "leakage_risk_notes": "Avoid combining identically with Kaggle mirror without deduplication.",
    },
    "phiusiil": {
        "dataset_id": "phiusiil",
        "dataset_name": "PhiUSIIL Phishing URL Dataset",
        "source": "https://archive.ics.uci.edu/dataset/967/phiusil-phishing-url-dataset",
        "domain": "phishing_url",
        "dataset_type": "tabular_csv",
        "expected_features": ["URL", "Domain", "URLLength"],
        "target_column": "label",
        "label_mapping": {"0": "phishing", "1": "legitimate"},
        "license_or_usage_restrictions": "CC BY 4.0 (UCI)",
        "synthetic_or_real": "real",
        "timestamp_column": None,
        "downloaded_status": "not_downloaded",
        "validation_status": "not_validated",
        "dataset_version": "v1",
        "ingestion_timestamp": None,
        "leakage_risk_notes": "Group by Domain so same domain does not appear in both train and test.",
    },
    "phishtank": {
        "dataset_id": "phishtank",
        "dataset_name": "PhishTank Live Feed",
        "source": "https://phishtank.org/",
        "domain": "phishing_url_feed",
        "dataset_type": "external_feed",
        "expected_features": ["phish_id", "url", "submission_time", "verified"],
        "target_column": "verified",
        "label_mapping": {"yes": "verified_phishing", "no": "unverified"},
        "license_or_usage_restrictions": "PhishTank Terms of Service / API key recommended",
        "synthetic_or_real": "real",
        "timestamp_column": "submission_time",
        "downloaded_status": "external_feed",
        "validation_status": "not_validated",
        "dataset_version": "live",
        "ingestion_timestamp": None,
        "leakage_risk_notes": "External feed; treat as phishing intelligence signal, not ground-truth legitimate set.",
    },
    "amlsim": {
        "dataset_id": "amlsim",
        "dataset_name": "IBM AMLSim",
        "source": "https://github.com/IBM/AMLSim",
        "domain": "aml_graph",
        "dataset_type": "graph_csv",
        "expected_features": ["SENDER_ACCOUNT_ID", "RECEIVER_ACCOUNT_ID", "TX_AMOUNT", "TIMESTAMP"],
        "target_column": "IS_FRAUD",
        "label_mapping": {"0": "legitimate", "1": "fraud"},
        "license_or_usage_restrictions": "Apache 2.0 (IBM)",
        "synthetic_or_real": "synthetic",
        "timestamp_column": "TIMESTAMP",
        "downloaded_status": "not_downloaded",
        "validation_status": "not_validated",
        "dataset_version": "v1",
        "ingestion_timestamp": None,
        "leakage_risk_notes": "Synthetic AML patterns; split temporally and keep separate from UPI data.",
    },
}


def list_datasets() -> list[dict[str, Any]]:
    return list(DATASET_REGISTRY.values())


def get_dataset(dataset_id: str) -> dict[str, Any] | None:
    return DATASET_REGISTRY.get(dataset_id.strip().lower())


def check_leakage_risks(dataset_id: str, columns: list[str]) -> list[str]:
    flagged = LEAKAGE_SENSITIVE_COLUMNS.get(dataset_id.strip().lower(), set())
    return sorted(set(columns) & flagged)


def validate_csv_dataset(dataset_id: str, csv_path: str, max_rows: int = 100_000) -> dict[str, Any]:
    """Read-only validation report for a locally downloaded CSV/TSV dataset."""
    meta = get_dataset(dataset_id)
    if meta is None:
        return {"valid": False, "error": f"Unknown dataset_id: {dataset_id}"}
    p = Path(csv_path)
    if not p.exists() or not p.is_file():
        return {"valid": False, "dataset_id": dataset_id, "error": "Dataset file not found."}
    if p.suffix.lower() not in {".csv", ".tsv"}:
        return {"valid": False, "dataset_id": dataset_id, "error": f"Unsupported file format: {p.suffix}"}

    delimiter = "\t" if p.suffix.lower() == ".tsv" else ","
    required = list(meta["expected_features"]) + [meta["target_column"]]
    target = meta["target_column"]

    missing_values = 0
    duplicates = 0
    seen_rows: set[tuple[str, ...]] = set()
    labels: Counter[str] = Counter()
    total_rows = 0

    with open(p, newline="", encoding="utf-8", errors="replace") as fh:
        reader = csv.DictReader(fh, delimiter=delimiter)
        columns = list(reader.fieldnames or [])
        missing_cols = sorted(set(required) - set(columns))
        if missing_cols:
            return {
                "valid": False,
                "dataset_id": dataset_id,
                "error": "Missing required columns.",
                "missing_columns": missing_cols,
            }
        for row in reader:
            if total_rows >= max_rows:
                break
            total_rows += 1
            sig = tuple((row.get(c) or "") for c in columns)
            if sig in seen_rows:
                duplicates += 1
            else:
                seen_rows.add(sig)
            for v in row.values():
                if v is None or str(v).strip() == "":
                    missing_values += 1
            labels[str(row.get(target) or "").strip()] += 1

    leakage_cols = check_leakage_risks(dataset_id, columns)
    return {
        "valid": True,
        "dataset_id": dataset_id,
        "synthetic_or_real": meta["synthetic_or_real"],
        "source": meta["source"],
        "total_rows": total_rows,
        "feature_count": len(columns),
        "label_distribution": dict(labels),
        "missing_values": missing_values,
        "duplicate_rows": duplicates,
        "timestamp_available": bool(meta.get("timestamp_column") and meta["timestamp_column"] in columns),
        "leakage_sensitive_columns_present": leakage_cols,
        "validated_at": datetime.now(timezone.utc).isoformat(),
    }

