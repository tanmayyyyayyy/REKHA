"""Duty-of-Care Audit Ledger: persistent append-only SHA-256 hash chain in SQLite/PostgreSQL."""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from typing import Any

from .db import LedgerEntryRow, SessionLocal


class DutyOfCareLedger:
    """Database-backed append-only SHA-256 hash-chained audit ledger."""

    @staticmethod
    def _compute_hash(
        index: int, timestamp: str, event_type: str, payload: dict[str, Any], prev_hash: str
    ) -> str:
        canonical = json.dumps(
            {
                "index": index,
                "timestamp": timestamp,
                "event_type": event_type,
                "payload": payload,
                "prev_hash": prev_hash,
            },
            sort_keys=True,
            separators=(",", ":"),
        )
        return hashlib.sha256(prev_hash.encode("utf-8") + canonical.encode("utf-8")).hexdigest()

    def append(self, event_type: str, payload: dict[str, Any]) -> dict[str, Any]:
        with SessionLocal() as db:
            last = db.query(LedgerEntryRow).order_by(LedgerEntryRow.entry_index.desc()).first()
            index = (last.entry_index + 1) if last else 0
            prev_hash = last.hash if last else "0" * 64
            timestamp = datetime.now(timezone.utc).isoformat()
            entry_hash = self._compute_hash(index, timestamp, event_type, payload, prev_hash)
            row = LedgerEntryRow(
                entry_index=index,
                timestamp=timestamp,
                event_type=event_type,
                payload=payload,
                prev_hash=prev_hash,
                hash=entry_hash,
            )
            db.add(row)
            db.commit()
            return {
                "index": row.entry_index,
                "timestamp": row.timestamp,
                "event_type": row.event_type,
                "payload": row.payload,
                "prev_hash": row.prev_hash,
                "hash": row.hash,
            }

    def entries(self) -> list[dict[str, Any]]:
        with SessionLocal() as db:
            rows = db.query(LedgerEntryRow).order_by(LedgerEntryRow.entry_index.asc()).all()
            return [
                {
                    "index": r.entry_index,
                    "timestamp": r.timestamp,
                    "event_type": r.event_type,
                    "payload": r.payload,
                    "prev_hash": r.prev_hash,
                    "hash": r.hash,
                }
                for r in rows
            ]

    def reset(self) -> None:
        with SessionLocal() as db:
            db.query(LedgerEntryRow).delete()
            db.commit()

    def tamper_row(self, index: int) -> bool:
        """Demo helper: mutates a row's payload in DB without updating its hash."""
        with SessionLocal() as db:
            row = db.query(LedgerEntryRow).filter(LedgerEntryRow.entry_index == index).first()
            if not row:
                return False
            new_payload = dict(row.payload)
            new_payload["tampered"] = True
            if "risk_score" in new_payload:
                new_payload["risk_score"] = 0
            row.payload = new_payload
            db.commit()
            return True

    def verify_chain(self) -> tuple[bool, str]:
        """Verify every link in the persisted SHA-256 hash chain."""
        with SessionLocal() as db:
            rows = db.query(LedgerEntryRow).order_by(LedgerEntryRow.entry_index.asc()).all()
            expected_prev = "0" * 64
            for expected_idx, row in enumerate(rows):
                if row.entry_index != expected_idx:
                    return False, f"Missing or reordered entry at index {expected_idx}"
                if row.prev_hash != expected_prev:
                    return False, f"Broken prev_hash link at index {row.entry_index}"
                recomputed = self._compute_hash(
                    row.entry_index,
                    row.timestamp,
                    row.event_type,
                    row.payload,
                    row.prev_hash,
                )
                if row.hash != recomputed:
                    return False, f"Hash mismatch (tampering detected) at index {row.entry_index}"
                expected_prev = row.hash
            return True, f"Verified {len(rows)} ledger entries intact."
