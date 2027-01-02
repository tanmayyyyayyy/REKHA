"""REKHA 3.16 — IBM AMLSim Synthetic Graph Ingestion & Pattern Detection.

All outputs are explicitly labelled as synthetic benchmark evidence, never
real-world AML detection accuracy.
"""
from __future__ import annotations

import csv
from collections import defaultdict
from pathlib import Path
from typing import Any

REQUIRED_COLS = ["SENDER_ACCOUNT_ID", "RECEIVER_ACCOUNT_ID", "TX_AMOUNT", "TIMESTAMP", "IS_FRAUD"]


def parse_amlsim_transactions(csv_path: str, max_rows: int = 50_000) -> dict[str, Any]:
    p = Path(csv_path)
    if not p.exists() or not p.is_file():
        return {"valid": False, "error": "AMLSim transaction file not found."}
    edges: list[dict[str, Any]] = []
    accounts: set[str] = set()
    fraud_edges = 0

    with open(p, newline="", encoding="utf-8", errors="replace") as fh:
        reader = csv.DictReader(fh)
        cols = list(reader.fieldnames or [])
        missing = sorted(set(REQUIRED_COLS) - set(cols))
        if missing:
            return {"valid": False, "error": "Missing required AMLSim columns.", "missing_columns": missing}
        for row in reader:
            if len(edges) >= max_rows:
                break
            src = str(row["SENDER_ACCOUNT_ID"]).strip()
            dst = str(row["RECEIVER_ACCOUNT_ID"]).strip()
            is_fraud = str(row["IS_FRAUD"]).strip().lower() in {"1", "true", "yes"}
            if is_fraud:
                fraud_edges += 1
            accounts.add(src)
            accounts.add(dst)
            edges.append({
                "src": src,
                "dst": dst,
                "amount": float(row["TX_AMOUNT"] or 0.0),
                "timestamp": str(row["TIMESTAMP"]).strip(),
                "is_fraud": is_fraud,
            })

    return {
        "valid": True,
        "source": "synthetic_amlsim",
        "account_count": len(accounts),
        "transaction_count": len(edges),
        "synthetic_fraud_edges": fraud_edges,
        "edges": edges,
    }


def detect_circular_transfers(edges: list[dict[str, Any]], max_len: int = 4) -> list[list[str]]:
    """Find directed cycles up to length `max_len` (e.g., A -> B -> C -> A)."""
    adj: dict[str, set[str]] = defaultdict(set)
    for e in edges:
        if e["src"] != e["dst"]:
            adj[e["src"]].add(e["dst"])

    cycles: set[tuple[str, ...]] = set()
    for start in sorted(adj.keys()):
        stack: list[tuple[str, list[str]]] = [(start, [start])]
        while stack:
            node, path = stack.pop()
            if len(path) > max_len:
                continue
            for nxt in adj.get(node, ()):
                if nxt == start and len(path) >= 2:
                    min_idx = path.index(min(path))
                    canon = tuple(path[min_idx:] + path[:min_idx])
                    cycles.add(canon)
                elif nxt not in path and len(path) < max_len:
                    stack.append((nxt, path + [nxt]))
    return [list(c) + [c[0]] for c in sorted(cycles)]


def detect_fan_in_fan_out(edges: list[dict[str, Any]], threshold: int = 3) -> dict[str, list[dict[str, Any]]]:
    """Identify potential mule fan-in and fan-out hubs (investigative signal only)."""
    in_senders: dict[str, set[str]] = defaultdict(set)
    out_receivers: dict[str, set[str]] = defaultdict(set)
    for e in edges:
        in_senders[e["dst"]].add(e["src"])
        out_receivers[e["src"]].add(e["dst"])
    fan_in = [
        {"account_id": acct, "unique_senders": len(srcs), "pattern": "fan_in"}
        for acct, srcs in in_senders.items()
        if len(srcs) >= threshold
    ]
    fan_out = [
        {"account_id": acct, "unique_receivers": len(dsts), "pattern": "fan_out"}
        for acct, dsts in out_receivers.items()
        if len(dsts) >= threshold
    ]
    return {"fan_in": fan_in, "fan_out": fan_out}


def import_amlsim_to_graph(edges: list[dict[str, Any]], graph: Any) -> dict[str, Any]:
    """Idempotently ingest parsed AMLSim edges into FraudGraphAdapter (Neo4j or fallback)."""
    ingested = 0
    for e in edges:
        src = str(e.get("src") or "").strip()
        dst = str(e.get("dst") or "").strip()
        if not src or not dst:
            continue
        graph.record_transaction_relation(src, dst)
        ingested += 1
    return {
        "source": "synthetic_amlsim",
        "backend": getattr(graph, "backend", "unknown"),
        "edges_ingested": ingested,
    }

