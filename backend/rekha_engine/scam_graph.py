"""REKHA 2.3: Scam Intelligence Graph (NetworkX) for connected beneficiary clusters."""

from __future__ import annotations

import networkx as nx


def build_scam_graph() -> dict:
    """Build a synthetic multi-user scam relationship graph and detect mule hubs."""
    g = nx.Graph()
    edges = [
        ("user_1", "refund.support@okaxis", "COLLECT_REQUEST"),
        ("user_2", "refund.support@okaxis", "QR_SCAN"),
        ("user_3", "refund.support@okaxis", "PAY"),
        ("user_3", "new.mule@okaxis", "PAY"),
        ("user_4", "new.mule@okaxis", "PAY"),
        ("user_5", "legit.store@okicici", "PAY"),
    ]
    for src, dst, kind in edges:
        g.add_edge(src, dst, kind=kind)

    hubs = [
        {"entity": node, "connections": deg}
        for node, deg in g.degree()
        if "@" in node and deg >= 2 and node != "legit.shop@okicici"
    ]
    hubs.sort(key=lambda x: x["connections"], reverse=True)
    return {
        "nodes": g.number_of_nodes(),
        "edges": g.number_of_edges(),
        "suspicious_hubs": hubs,
    }

