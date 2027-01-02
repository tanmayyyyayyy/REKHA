from ml_pipeline.dataset_registry import (
    DATASET_REGISTRY,
    check_leakage_risks,
    get_dataset,
    list_datasets,
    validate_csv_dataset,
)


def test_registry_contains_all_eight_datasets():
    ids = {d["dataset_id"] for d in list_datasets()}
    expected = {
        "paysim",
        "creditcard",
        "ieee_cis",
        "sms_spam_kaggle",
        "sms_spam_uci",
        "phiusiil",
        "phishtank",
        "amlsim",
    }
    assert expected == ids
    assert get_dataset("paysim")["synthetic_or_real"] == "synthetic"
    assert len(DATASET_REGISTRY) == 8


def test_validate_csv_dataset_reports_duplicates_and_leakage(tmp_path):
    csv_file = tmp_path / "paysim_sample.csv"
    csv_file.write_text(
        "step,type,amount,oldbalanceOrg,newbalanceOrig,oldbalanceDest,newbalanceDest,isFraud\n"
        "1,TRANSFER,1000,1000,0,0,0,1\n"
        "1,TRANSFER,1000,1000,0,0,0,1\n"
        "2,PAYMENT,50,500,450,0,50,0\n",
        encoding="utf-8",
    )
    report = validate_csv_dataset("paysim", str(csv_file))
    assert report["valid"] is True
    assert report["total_rows"] == 3
    assert report["duplicate_rows"] == 1
    assert report["label_distribution"] == {"1": 2, "0": 1}
    assert report["timestamp_available"] is True
    assert "newbalanceOrig" in report["leakage_sensitive_columns_present"]


def test_validate_csv_dataset_missing_columns_and_invalid_format(tmp_path):
    bad_cols = tmp_path / "bad.csv"
    bad_cols.write_text("step,amount\n1,100\n", encoding="utf-8")
    res = validate_csv_dataset("paysim", str(bad_cols))
    assert res["valid"] is False
    assert "isFraud" in res["missing_columns"]

    bad_ext = tmp_path / "bad.json"
    bad_ext.write_text("{}", encoding="utf-8")
    assert validate_csv_dataset("paysim", str(bad_ext))["valid"] is False

    assert validate_csv_dataset("paysim", str(tmp_path / "missing.csv"))["valid"] is False
    assert check_leakage_risks("paysim", ["amount", "orig_drained"]) == ["orig_drained"]

