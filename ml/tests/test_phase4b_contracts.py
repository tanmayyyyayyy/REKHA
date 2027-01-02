import json
import hashlib
import hashlib
import importlib.util
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
SMOKE_PATH = ROOT / "ml/training/local_inference_smoke.py"
spec = importlib.util.spec_from_file_location("rekha_local_inference_smoke", SMOKE_PATH)
smoke = importlib.util.module_from_spec(spec)
spec.loader.exec_module(smoke)


class Phase4BContractTests(unittest.TestCase):
    def test_phase4c_registry_marks_every_research_model_rejected(self):
        registry_path = ROOT / "ml" / "registry" / "model_registry.json"
        registry = json.loads(registry_path.read_text(encoding="utf-8"))
        self.assertGreaterEqual(len(registry["models"]), 4)
        for model in registry["models"]:
            self.assertEqual(model["validation_status"], "rejected")
            self.assertEqual(model["compatibility_status"], "incompatible")
            self.assertFalse(model["application_allowed"])
            self.assertEqual(len(model["artifact_sha256"]), 64)

    def test_phase4c_registry_tree_artifact_hashes_match_local_outputs_when_present(self):
        registry = json.loads((ROOT / "ml" / "registry" / "model_registry.json").read_text(encoding="utf-8"))
        outputs = ROOT / "ml" / "artifacts" / "upi-benchmark" / "rekha_ml_outputs"
        for model in registry["models"]:
            name = model["name"]
            artifact = {"xgboost": "xgboost_model.json", "lightgbm": "lightgbm_model.txt"}.get(name)
            if not artifact or not (outputs / artifact).exists():
                continue
            digest = hashlib.sha256((outputs / artifact).read_bytes()).hexdigest()
            self.assertEqual(digest, model["artifact_sha256"])

    def test_payment_feature_contract_uses_only_preconfirmation_fields(self):
        contract = json.loads((ROOT / "ml/contracts/rekha-prepayment-features.json").read_text(encoding="utf-8"))
        self.assertEqual(contract["assessment_time"], "before simulated payment confirmation")
        self.assertIn("amount_minor", [item["name"] for item in contract["features"]])
        excluded = " ".join(contract["explicitly_unavailable_or_excluded"]).casefold()
        self.assertIn("post-payment", excluded)
        self.assertIn("source/destination account balances", excluded)
        self.assertIn("no current candidate model is compatible", contract["deployment_status"].casefold())

    def test_kaggle_kernel_is_private_and_contains_no_personal_sources(self):
        metadata = json.loads((ROOT / "ml/kaggle/rekha-4b-upi-benchmark/kernel-metadata.json").read_text(encoding="utf-8"))
        self.assertEqual(metadata["is_private"], "true")
        self.assertEqual(metadata["enable_gpu"], "false")
        self.assertEqual(metadata["enable_internet"], "false")
        self.assertEqual(metadata["dataset_sources"], ["skullagos5246/upi-transactions-2024-dataset"])
        self.assertEqual(metadata["competition_sources"], [])
        self.assertEqual(metadata["kernel_sources"], [])
        code = (ROOT / "ml/kaggle/rekha-4b-upi-benchmark/main.py").read_text(encoding="utf-8").casefold()
        self.assertNotIn("kaggle.json", code)
        self.assertNotIn("statement.csv", code)
        self.assertNotIn("database_url", code)

    def test_gitignore_excludes_credentials_and_generated_artifacts(self):
        ignore = (ROOT / ".gitignore").read_text(encoding="utf-8")
        for pattern in ("kaggle.json", "ml/datasets/**", "ml/artifacts/**", "*.joblib", "*.pkl"):
            self.assertIn(pattern, ignore)

    def test_preprocessing_parity_handles_known_unknown_and_missing_inputs(self):
        config = {"amount_inr": {"median_imputation": 100.0, "mean": 100.0, "scale": 50.0},
                  "transaction_type": {"missing_replacement": "P2P", "categories": ["P2P", "P2M"]}}
        self.assertEqual(smoke.make_row(150.0, "P2M", config), [1.0, 0.0, 1.0])
        self.assertEqual(smoke.make_row(None, "new type", config), [0.0, 0.0, 0.0])
        self.assertEqual(smoke.make_row(None, None, config), [0.0, 1.0, 0.0])

    def test_artifact_integrity_check_rejects_tampered_file(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            artifact = root / "model.json"
            artifact.write_bytes(b"fictional artifact")
            digest = hashlib.sha256(artifact.read_bytes()).hexdigest()
            (root / "artifact_checksums.txt").write_text(f"{digest}  model.json\n", encoding="utf-8")
            self.assertEqual(smoke.verify_checksums(root), {"model.json": digest})
            artifact.write_bytes(b"modified")
            with self.assertRaisesRegex(ValueError, "checksum mismatch"):
                smoke.verify_checksums(root)


if __name__ == "__main__":
    unittest.main()
