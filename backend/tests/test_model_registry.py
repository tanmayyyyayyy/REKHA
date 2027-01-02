from fastapi.testclient import TestClient

from main import app
from ml_pipeline.model_registry import get_model, list_models
from rekha_engine.auth import create_sandbox_token


def test_model_registry_keeps_three_independent_models():
    models = list_models()
    ids = {m["model_id"] for m in models}
    assert ids == {"paysim_xgb_v1", "creditcard_xgb_exp_v1", "ieee_cis_xgb_exp_v1"}
    assert get_model("paysim_xgb_v1")["artifact_available"] is True
    assert get_model("creditcard_xgb_exp_v1")["model_status"] == "unavailable"
    assert get_model("ieee_cis_xgb_exp_v1")["model_status"] == "unavailable"


def test_models_api_auth_and_lookup():
    client = TestClient(app)
    assert client.get("/api/v1/models").status_code == 401
    hdr = {"Authorization": f"Bearer {create_sandbox_token('m_user', 'payer')}"}
    res = client.get("/api/v1/models", headers=hdr)
    assert res.status_code == 200 and res.json()["count"] == 3
    assert client.get("/api/v1/models/paysim_xgb_v1", headers=hdr).status_code == 200
    assert client.get("/api/v1/models/nonexistent", headers=hdr).status_code == 404
    unavail = client.post("/api/v1/models/creditcard_xgb_exp_v1/predict", json={}, headers=hdr)
    assert unavail.status_code == 200 and unavail.json()["model_loaded"] is False
    assert unavail.json()["status"] == "unavailable"
    assert client.get("/api/v1/models/creditcard_xgb_exp_v1/metrics", headers=hdr).json()["available"] is False
    exp_unavail = client.post("/api/v1/models/ieee_cis_xgb_exp_v1/explain", json={}, headers=hdr)
    assert exp_unavail.status_code == 200 and exp_unavail.json()["available"] is False
    assert exp_unavail.json()["explanations"] == []


def test_experimental_creditcard_and_ieee_cis_pipelines_on_fixtures(tmp_path):
    import pytest

    pytest.importorskip("pandas")
    pytest.importorskip("xgboost")
    from ml_pipeline.train_creditcard import FEATURES as CC_FEATURES, train_creditcard
    from ml_pipeline.train_ieee_cis import train_ieee_cis

    cc_csv = tmp_path / "cc.csv"
    header = ",".join(CC_FEATURES + ["Class"])
    rows = [",".join([str(i)] + [str(10 * (i % 5))] + [str(0.1 * (i % 3))] * 28 + [str(1 if i % 4 == 0 else 0)]) for i in range(1, 21)]
    cc_csv.write_text("\n".join([header] + rows), encoding="utf-8")
    cc_metrics = train_creditcard(str(cc_csv), out_dir=str(tmp_path / "out"))
    assert cc_metrics["model_id"] == "creditcard_xgb_exp_v1"
    assert (tmp_path / "out" / "creditcard_xgb_exp.json").exists()

    tx_csv = tmp_path / "tx.csv"
    tx_rows = ["TransactionID,TransactionDT,TransactionAmt,isFraud"] + [
        f"{i},{i * 100},{50 + i * 5},{1 if i % 4 == 0 else 0}" for i in range(1, 21)
    ]
    tx_csv.write_text("\n".join(tx_rows), encoding="utf-8")
    id_csv = tmp_path / "id.csv"
    id_csv.write_text("TransactionID,DeviceType\n1,desktop\n2,mobile\n", encoding="utf-8")
    ie_metrics = train_ieee_cis(str(tx_csv), str(id_csv), out_dir=str(tmp_path / "out"))
    assert ie_metrics["model_id"] == "ieee_cis_xgb_exp_v1"
    assert (tmp_path / "out" / "ieee_cis_xgb_exp.json").exists()

