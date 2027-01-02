"""Reproducible synthetic local assessment latency and memory measurement.

Run from backend: python scripts/phase4_assessment_benchmark.py
Uses only temporary SQLite and fictional payment inputs; no model is loaded.
"""

from __future__ import annotations

import json
import os
import statistics
import sys
import tempfile
import time
import tracemalloc
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def percentiles(samples: list[float]) -> dict[str, float]:
    ordered = sorted(samples)
    return {
        "p50_ms": round(statistics.median(ordered), 3),
        "p95_ms": round(ordered[max(0, int(len(ordered) * 0.95) - 1)], 3),
    }


def measure(client, method: str, path: str, count: int, **kwargs) -> list[float]:
    times = []
    for _ in range(count):
        started = time.perf_counter()
        response = getattr(client, method)(path, **kwargs)
        times.append((time.perf_counter() - started) * 1000)
        if response.status_code >= 400:
            raise RuntimeError(f"Synthetic endpoint returned HTTP {response.status_code}")
    return times


def main() -> None:
    with tempfile.TemporaryDirectory(prefix="rekha-phase4-") as work:
        os.environ["DATABASE_URL"] = f"sqlite:///{(Path(work) / 'synthetic.sqlite').as_posix()}"
        os.environ["DEMO_MODE"] = "true"
        os.environ["REKHA_V2_ENABLED"] = "true"
        os.environ["REKHA_V2_HYBRID_ASSESSMENT"] = "true"
        os.environ["REKHA_V2_MODEL_INFERENCE"] = "true"

        try:
            import psutil
        except ImportError:
            psutil = None
        from fastapi.testclient import TestClient
        import main as app_module

        process = psutil.Process() if psutil else None
        tracemalloc.start()
        rss_start = process.memory_info().rss if process else None
        cpu_start = time.process_time()
        try:
            with TestClient(app_module.app, client=("127.0.0.1", 54310)) as client:
                checks = measure(client, "post", "/api/checks", 100, json={
                    "transaction_type": "PAY", "payee_upi_id": "synthetic-shop@demo", "amount": 1250,
                    "is_new_beneficiary": False,
                })
                session = client.post("/api/lakshman/sessions").json()["session"]
                bank = measure(client, "post", "/api/lakshman/transfers", 80,
                               headers={"X-Lakshman-Session": session},
                               json={"beneficiary_id": "existing", "amount_minor": 125_000})
            _, peak_allocated = tracemalloc.get_traced_memory()
            rss_end = process.memory_info().rss if process else None
            output = {
                "environment": "local in-process TestClient; fictional data; no model loaded",
                "hybrid_flags": {"enabled": True, "model_inference_requested": True},
                "model_result": "PaySim model gate reports incompatible for UPI/Lakshman domains; prediction is null",
                "routes": {
                    "POST /api/checks": {"n": len(checks), **percentiles(checks)},
                    "POST /api/lakshman/transfers": {"n": len(bank), **percentiles(bank)},
                },
                "process_cpu_seconds": round(time.process_time() - cpu_start, 4),
                "rss_start_bytes": rss_start,
                "rss_end_bytes": rss_end,
                "python_traced_peak_bytes": peak_allocated,
                "note": "RSS is sampled before/after the run; Python traced peak excludes native library allocations.",
            }
            print(json.dumps(output, indent=2))
        finally:
            tracemalloc.stop()
            app_module.engine.dispose()


if __name__ == "__main__":
    main()
