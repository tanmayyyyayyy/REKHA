"""Neo4j Fraud Intelligence Network adapter with graceful in-memory fallback."""
from __future__ import annotations

import os
from typing import Any


class FraudGraphAdapter:
    """Stores payee-account-report relationships in Neo4j when configured, else in memory."""

    def __init__(self, uri: str | None = None, user: str | None = None, password: str | None = None) -> None:
        self.uri = uri or os.getenv("NEO4J_URI", "")
        self.user = user or os.getenv("NEO4J_USER", "neo4j")
        self.password = password or os.getenv("NEO4J_PASSWORD", "")
        self._driver: Any = None
        self._memory_reports: dict[str, set[str]] = {}
        if self.uri:
            try:
                from neo4j import GraphDatabase  # type: ignore
                self._driver = GraphDatabase.driver(self.uri, auth=(self.user, self.password))
            except Exception:
                self._driver = None

    @property
    def backend(self) -> str:
        return "neo4j" if self._driver is not None else "in_memory_fallback"

    def record_report(self, account_id: str, payee_upi_id: str) -> int:
        acct = account_id.strip().lower()
        payee = payee_upi_id.strip().lower()
        if self._driver is not None:
            with self._driver.session() as session:
                session.run(
                    "MERGE (a:Account {id: $acct}) "
                    "MERGE (p:Payee {upi_id: $payee}) "
                    "MERGE (a)-[:REPORTED]->(p)",
                    acct=acct,
                    payee=payee,
                )
                rec = session.run(
                    "MATCH (a:Account)-[:REPORTED]->(p:Payee {upi_id: $payee}) RETURN count(DISTINCT a) AS cnt",
                    payee=payee,
                ).single()
                return int(rec["cnt"]) if rec else 0
        self._memory_reports.setdefault(payee, set()).add(acct)
        return len(self._memory_reports[payee])

    def distinct_reporter_count(self, payee_upi_id: str) -> int:
        payee = payee_upi_id.strip().lower()
        if self._driver is not None:
            with self._driver.session() as session:
                rec = session.run(
                    "MATCH (a:Account)-[:REPORTED]->(p:Payee {upi_id: $payee}) RETURN count(DISTINCT a) AS cnt",
                    payee=payee,
                ).single()
                return int(rec["cnt"]) if rec else 0
        return len(self._memory_reports.get(payee, set()))

