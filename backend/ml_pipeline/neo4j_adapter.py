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
        self._memory_payee_accounts: dict[str, set[str]] = {}
        self._memory_device_accounts: dict[str, set[str]] = {}
        if self.uri:
            try:
                from neo4j import GraphDatabase  # type: ignore
                self._driver = GraphDatabase.driver(self.uri, auth=(self.user, self.password))
            except Exception:
                self._driver = None

    @property
    def backend(self) -> str:
        return "neo4j" if self._driver is not None else "in_memory_fallback"

    def ensure_constraints(self) -> bool:
        """Create uniqueness constraints for Account, Payee, and Device when Neo4j is live."""
        if self._driver is None:
            return False
        stmts = [
            "CREATE CONSTRAINT account_id_unique IF NOT EXISTS FOR (a:Account) REQUIRE a.id IS UNIQUE",
            "CREATE CONSTRAINT payee_upi_unique IF NOT EXISTS FOR (p:Payee) REQUIRE p.upi_id IS UNIQUE",
            "CREATE CONSTRAINT device_id_unique IF NOT EXISTS FOR (d:Device) REQUIRE d.id IS UNIQUE",
        ]
        with self._driver.session() as session:
            for stmt in stmts:
                session.run(stmt)
        return True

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

    def record_transaction_relation(
        self, account_id: str, payee_upi_id: str, device_id: str | None = None
    ) -> None:
        acct = account_id.strip().lower()
        payee = payee_upi_id.strip().lower()
        dev = (device_id or "").strip().lower()
        if self._driver is not None:
            with self._driver.session() as session:
                session.run(
                    "MERGE (a:Account {id: $acct}) "
                    "MERGE (p:Payee {upi_id: $payee}) "
                    "MERGE (a)-[:PAID]->(p)",
                    acct=acct,
                    payee=payee,
                )
                if dev:
                    session.run(
                        "MERGE (a:Account {id: $acct}) "
                        "MERGE (d:Device {id: $dev}) "
                        "MERGE (a)-[:USED_DEVICE]->(d)",
                        acct=acct,
                        dev=dev,
                    )
            return
        self._memory_payee_accounts.setdefault(payee, set()).add(acct)
        if dev:
            self._memory_device_accounts.setdefault(dev, set()).add(acct)

    def detect_fraud_rings(self, min_accounts: int = 2) -> dict[str, Any]:
        """Identify payees and devices shared by multiple distinct accounts."""
        if self._driver is not None:
            with self._driver.session() as session:
                payees = [
                    {"entity": r["payee"], "account_count": int(r["cnt"]), "kind": "shared_payee"}
                    for r in session.run(
                        "MATCH (a:Account)-[:PAID]->(p:Payee) "
                        "WITH p.upi_id AS payee, count(DISTINCT a) AS cnt "
                        "WHERE cnt >= $min_accounts RETURN payee, cnt ORDER BY cnt DESC LIMIT 20",
                        min_accounts=min_accounts,
                    )
                ]
                devices = [
                    {"entity": r["dev"], "account_count": int(r["cnt"]), "kind": "shared_device"}
                    for r in session.run(
                        "MATCH (a:Account)-[:USED_DEVICE]->(d:Device) "
                        "WITH d.id AS dev, count(DISTINCT a) AS cnt "
                        "WHERE cnt >= $min_accounts RETURN dev, cnt ORDER BY cnt DESC LIMIT 20",
                        min_accounts=min_accounts,
                    )
                ]
            return {"backend": self.backend, "shared_payees": payees, "shared_devices": devices}

        payees = [
            {"entity": p, "account_count": len(accts), "kind": "shared_payee"}
            for p, accts in self._memory_payee_accounts.items()
            if len(accts) >= min_accounts
        ]
        devices = [
            {"entity": d, "account_count": len(accts), "kind": "shared_device"}
            for d, accts in self._memory_device_accounts.items()
            if len(accts) >= min_accounts
        ]
        return {"backend": self.backend, "shared_payees": payees, "shared_devices": devices}

    def discover_connected_accounts(self, account_id: str, max_hops: int = 2) -> dict[str, Any]:
        """Multi-hop BFS/Cypher traversal discovering connected accounts and path explanations."""
        start = account_id.strip().lower()
        hops = max(1, min(int(max_hops), 4))
        if self._driver is not None:
            with self._driver.session() as session:
                records = session.run(
                    f"MATCH p = (a:Account {{id: $start}})-[:PAID|USED_DEVICE*2..{hops * 2}]-(b:Account) "
                    "WHERE b.id <> $start "
                    "RETURN DISTINCT b.id AS account_id, [n IN nodes(p) | coalesce(n.id, n.upi_id)] AS path "
                    "LIMIT 50",
                    start=start,
                )
                connected = [
                    {"account_id": r["account_id"], "path": list(r["path"]), "hops": max(1, (len(r["path"]) - 1) // 2)}
                    for r in records
                ]
            return {"backend": self.backend, "account_id": start, "max_hops": hops, "connected_accounts": connected}

        # Build undirected bipartite adjacency map: account <-> payee/device
        adj: dict[str, set[str]] = {}
        for payee, accts in self._memory_payee_accounts.items():
            pnode = f"payee:{payee}"
            for a in accts:
                anode = f"account:{a}"
                adj.setdefault(anode, set()).add(pnode)
                adj.setdefault(pnode, set()).add(anode)
        for dev, accts in self._memory_device_accounts.items():
            dnode = f"device:{dev}"
            for a in accts:
                anode = f"account:{a}"
                adj.setdefault(anode, set()).add(dnode)
                adj.setdefault(dnode, set()).add(anode)

        start_node = f"account:{start}"
        visited: set[str] = {start_node}
        queue: list[tuple[str, list[str]]] = [(start_node, [start_node])]
        connected: list[dict[str, Any]] = []

        while queue:
            node, path = queue.pop(0)
            acct_hops = (len(path) - 1) // 2
            if acct_hops >= hops:
                continue
            for nxt in adj.get(node, ()):
                if nxt in visited:
                    continue
                visited.add(nxt)
                new_path = path + [nxt]
                if nxt.startswith("account:") and nxt != start_node:
                    connected.append({
                        "account_id": nxt.split(":", 1)[1],
                        "hops": (len(new_path) - 1) // 2,
                        "path": new_path,
                    })
                queue.append((nxt, new_path))

        return {"backend": self.backend, "account_id": start, "max_hops": hops, "connected_accounts": connected}

