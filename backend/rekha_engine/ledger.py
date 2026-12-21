"""Duty-of-Care Audit Ledger: append-only SHA-256 tamper-evident hash chain."""

from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from typing import Any


@dataclass
class LedgerEntry:
    index: int
    timestamp: str
    event_type: str
    payload: dict[str, Any]
    prev_hash: str
    hash: str


class DutyOfCareLedger:
    """Append-only SHA-256 hash-chained audit ledger."""

    def __init__(self) -> None:
        self._entries: list[LedgerEntry] = []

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

    def append(self, event_type: str, payload: dict[str, Any]) -> LedgerEntry:
        index = len(self._entries)
        timestamp = datetime.now(timezone.utc).isoformat()
        prev_hash = self._entries[-1].hash if self._entries else "0" * 64
        entry_hash = self._compute_hash(index, timestamp, event_type, payload, prev_hash)
        entry = LedgerEntry(
            index=index,
            timestamp=timestamp,
            event_type=event_type,
            payload=payload,
            prev_hash=prev_hash,
            hash=entry_hash,
        )
        self._entries.append(entry)
        return entry

    def entries(self) -> list[dict[str, Any]]:
        return [asdict(e) for e in self._entries]

    def reset(self) -> None:
        self._entries.clear()

    def tamper_row(self, index: int) -> bool:
        """Demo helper: mutates a row's payload without updating its hash."""
        if 0 <= index < len(self._entries):
            self._entries[index].payload["tampered"] = True
            if "risk_score" in self._entries[index].payload:
                self._entries[index].payload["risk_score"] = 0
            return True
        return False

    def verify_chain(self) -> tuple[bool, str]:
        """Verify every link in the SHA-256 hash chain."""
        expected_prev = "0" * 64
        for entry in self._entries:
            if entry.prev_hash != expected_prev:
                return False, f"Broken prev_hash link at index {entry.index}"
            recomputed = self._compute_hash(
                entry.index,
                entry.timestamp,
                entry.event_type,
                entry.payload,
                entry.prev_hash,
            )
            if entry.hash != recomputed:
                return False, f"Hash mismatch (tampering detected) at index {entry.index}"
            expected_prev = entry.hash
        return True, f"Verified {len(self._entries)} ledger entries intact."
