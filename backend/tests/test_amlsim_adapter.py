from ml_pipeline.amlsim_adapter import (
    detect_circular_transfers,
    detect_fan_in_fan_out,
    parse_amlsim_transactions,
)


def test_amlsim_parse_cycles_and_fan_in_fan_out(tmp_path):
    csv_path = tmp_path / "tx.csv"
    csv_path.write_text(
        "SENDER_ACCOUNT_ID,RECEIVER_ACCOUNT_ID,TX_AMOUNT,TIMESTAMP,IS_FRAUD\n"
        "A,B,100,1,1\n"
        "B,C,95,2,1\n"
        "C,A,90,3,1\n"
        "S1,HUB,50,4,0\n"
        "S2,HUB,50,5,0\n"
        "S3,HUB,50,6,0\n"
        "HUB,R1,40,7,0\n"
        "HUB,R2,40,8,0\n"
        "HUB,R3,40,9,0\n",
        encoding="utf-8",
    )
    parsed = parse_amlsim_transactions(str(csv_path))
    assert parsed["valid"] is True
    assert parsed["source"] == "synthetic_amlsim"
    assert parsed["transaction_count"] == 9
    assert parsed["synthetic_fraud_edges"] == 3

    cycles = detect_circular_transfers(parsed["edges"], max_len=4)
    assert ["A", "B", "C", "A"] in cycles

    hubs = detect_fan_in_fan_out(parsed["edges"], threshold=3)
    assert any(h["account_id"] == "HUB" for h in hubs["fan_in"])
    assert any(h["account_id"] == "HUB" for h in hubs["fan_out"])

    from ml_pipeline.amlsim_adapter import import_amlsim_to_graph
    from ml_pipeline.neo4j_adapter import FraudGraphAdapter

    g = FraudGraphAdapter(uri="")
    res = import_amlsim_to_graph(parsed["edges"], g)
    assert res["source"] == "synthetic_amlsim"
    assert res["edges_ingested"] == 9
    assert g.backend == "in_memory_fallback"


def test_aml_analyze_api_rbac_and_response():
    from fastapi.testclient import TestClient
    from main import app
    from rekha_engine.auth import create_sandbox_token

    client = TestClient(app)
    payload = {
        "edges": [
            {"src": "A", "dst": "B", "amount": 100},
            {"src": "B", "dst": "C", "amount": 90},
            {"src": "C", "dst": "A", "amount": 80},
        ],
        "ingest_to_graph": False,
    }
    assert client.post("/api/v1/aml/analyze", json=payload).status_code == 401
    payer_hdr = {"Authorization": f"Bearer {create_sandbox_token('aml_p', 'payer')}"}
    admin_hdr = {"Authorization": f"Bearer {create_sandbox_token('aml_a', 'admin')}"}
    assert client.post("/api/v1/aml/analyze", json=payload, headers=payer_hdr).status_code == 403
    ok = client.post("/api/v1/aml/analyze", json=payload, headers=admin_hdr)
    assert ok.status_code == 200
    assert ["A", "B", "C", "A"] in ok.json()["circular_transfers"]
    assert ok.json()["source"] == "synthetic_amlsim"

    # Invalid empty edges payload -> 422
    assert client.post("/api/v1/aml/analyze", json={"edges": []}, headers=admin_hdr).status_code == 422

    # Duplicate ingestion is idempotent on in-memory graph
    from ml_pipeline.amlsim_adapter import import_amlsim_to_graph
    from ml_pipeline.neo4j_adapter import FraudGraphAdapter

    g = FraudGraphAdapter(uri="")
    import_amlsim_to_graph(payload["edges"], g)
    import_amlsim_to_graph(payload["edges"], g)
    assert g.backend == "in_memory_fallback"

