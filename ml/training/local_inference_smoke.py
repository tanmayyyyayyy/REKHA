"""Data-free CPU artifact smoke test for experimental Kaggle outputs.

Run with the isolated interpreter after optional xgboost/lightgbm/numpy/psutil
installation. Only fictional numeric and category examples are evaluated.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import statistics
import time


def verify_checksums(root: Path) -> dict[str, str]:
    expected = {}
    for line in (root / "artifact_checksums.txt").read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        digest, name = line.split(maxsplit=1)
        name = name.strip()
        if Path(name).name != name:
            raise ValueError("Checksum entry contains an unsafe artifact path")
        actual = hashlib.sha256((root / name).read_bytes()).hexdigest()
        if actual != digest:
            raise ValueError(f"Artifact checksum mismatch: {name}")
        expected[name] = digest
    return expected


def make_row(amount: float | None, kind: str | None, config: dict) -> list[float]:
    amount_cfg = config["amount_inr"]
    if amount is None or not math.isfinite(amount):
        amount = amount_cfg["median_imputation"]
    scaled = (amount - amount_cfg["mean"]) / amount_cfg["scale"]
    type_cfg = config["transaction_type"]
    if not kind:
        kind = type_cfg["missing_replacement"]
    categories = type_cfg["categories"]
    return [scaled, *[1.0 if kind == category else 0.0 for category in categories]]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("artifact_dir", type=Path)
    parser.add_argument("--repetitions", type=int, default=300)
    args = parser.parse_args()
    root = args.artifact_dir
    hashes = verify_checksums(root)
    config = json.loads((root / "preprocessing_config.json").read_text(encoding="utf-8"))
    metadata = json.loads((root / "model_metadata.json").read_text(encoding="utf-8"))
    if metadata.get("application_enabled") is not False or metadata.get("application_compatibility") != "incompatible":
        raise ValueError("Refusing artifact with unexpected application status")
    import numpy as np
    wall_start = time.perf_counter()
    try:
        import psutil
        process = psutil.Process()
        rss_before = process.memory_info().rss
        cpu_before = process.cpu_times()
    except ImportError:
        process = None
        rss_before = None
    x = np.asarray([
        make_row(18750.0, "P2M", config),
        make_row(500.0, "P2P", config),
        make_row(None, "unknown-future-category", config),
    ], dtype=np.float32)
    results = {}
    loaders = {}
    try:
        import xgboost as xgb
        def load_xgb():
            model = xgb.Booster()
            model.load_model(str(root / "xgboost_model.json"))
            model.set_param({"nthread": 2})
            return lambda: model.predict(xgb.DMatrix(x))
        loaders["xgboost"] = load_xgb
    except ImportError:
        results["xgboost"] = {"state": "dependency_unavailable"}
    try:
        import lightgbm as lgb
        def load_lgb():
            model = lgb.Booster(model_file=str(root / "lightgbm_model.txt"))
            return lambda: model.predict(x, num_threads=2)
        loaders["lightgbm"] = load_lgb
    except ImportError:
        results["lightgbm"] = {"state": "dependency_unavailable"}
    metrics = json.loads((root / "evaluation_metrics.json").read_text(encoding="utf-8"))
    logistic_result = metrics["model_results"]["logistic_regression_balanced"]
    coef = np.asarray(logistic_result["logistic_parameters"]["coefficients"][0], dtype=float)
    intercept = float(logistic_result["logistic_parameters"]["intercept"][0])
    def logistic_predict():
        z = np.clip(x.astype(float) @ coef + intercept, -700, 700)
        return 1.0 / (1.0 + np.exp(-z))
    start = time.perf_counter()
    first = logistic_predict()
    load_ms = (time.perf_counter() - start) * 1000
    timings = []
    for _ in range(max(20, args.repetitions)):
        start = time.perf_counter(); output = logistic_predict(); timings.append((time.perf_counter() - start) * 1000)
        if not np.allclose(output, first, rtol=0, atol=1e-12):
            raise ValueError("Logistic smoke output is not deterministic")
    results["logistic_regression_balanced"] = {"state": "loaded_from_json_parameters", "load_ms": load_ms,
        "latency_p50_ms_for_3_rows": statistics.median(timings),
        "latency_p95_ms_for_3_rows": sorted(timings)[int(.95 * (len(timings)-1))],
        "artifact_size_bytes": sum((root / file).stat().st_size for file in ("evaluation_metrics.json", "preprocessing_config.json")),
        "score_outputs_finite": bool(np.isfinite(first).all()), "fictional_score_range": [float(first.min()), float(first.max())]}
    for name, loader in loaders.items():
        start = time.perf_counter(); predict = loader(); load_ms = (time.perf_counter() - start) * 1000
        first = predict()
        latencies = []
        for _ in range(max(20, args.repetitions)):
            start = time.perf_counter(); current = predict(); latencies.append((time.perf_counter() - start) * 1000)
            if not np.allclose(current, first, rtol=0, atol=1e-7):
                raise ValueError(f"{name} output is not deterministic")
        model_file = "xgboost_model.json" if name == "xgboost" else "lightgbm_model.txt"
        results[name] = {"state": "loaded_native_cpu_artifact", "load_ms": load_ms,
            "latency_p50_ms_for_3_rows": statistics.median(latencies),
            "latency_p95_ms_for_3_rows": sorted(latencies)[int(.95 * (len(latencies)-1))],
            "artifact_size_bytes": (root / model_file).stat().st_size,
            "score_outputs_finite": bool(np.isfinite(first).all()),
            "fictional_score_range": [float(np.min(first)), float(np.max(first))]}
    rss_after = process.memory_info().rss if process else None
    wall_seconds = time.perf_counter() - wall_start
    cpu_after = process.cpu_times() if process else None
    cpu_seconds = ((cpu_after.user + cpu_after.system) - (cpu_before.user + cpu_before.system)) if process else None
    print(json.dumps({"artifact_checksums_verified": len(hashes), "model_status": metadata["application_compatibility"],
        "memory_rss_before_bytes": rss_before, "memory_rss_after_bytes": rss_after,
        "memory_rss_delta_bytes": rss_after - rss_before if rss_before is not None else None,
        "process_cpu_seconds": cpu_seconds, "measurement_wall_seconds": wall_seconds,
        "average_one_core_cpu_percent_during_smoke": (cpu_seconds / wall_seconds * 100) if cpu_seconds is not None and wall_seconds else None,
        "results": results,
        "interpretation": "Synthetic benchmark score smoke tests only; no real payment/customer data and no live inference."}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
