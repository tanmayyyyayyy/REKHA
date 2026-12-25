"""Measure /v1/assess latency and error rate under concurrent load."""

import statistics
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def one_request(i: int) -> tuple[int, float]:
    t0 = time.perf_counter()
    res = client.post(
        "/v1/assess",
        headers={
            "X-API-Key": "pk_sandbox_bank_alpha",
            "Idempotency-Key": f"load_{i}_{time.time_ns()}",
        },
        json={
            "layer1": {
                "transaction_type": "PAY",
                "payee_upi_id": "store.verified@okicici",
                "amount": 1200,
                "is_new_beneficiary": False,
                "active_unknown_call": False,
            },
            "layer2": {"events": []},
        },
    )
    ms = (time.perf_counter() - t0) * 1000.0
    return res.status_code, ms


def main(n: int = 50, workers: int = 1) -> None:
    with ThreadPoolExecutor(max_workers=workers) as pool:
        results = list(pool.map(one_request, range(n)))
    latencies = sorted(ms for _, ms in results)
    errors = sum(1 for code, _ in results if code != 200)
    p50 = statistics.median(latencies)
    p95 = latencies[int(0.95 * len(latencies)) - 1]
    print(f"Load Test ({n} requests, {workers} workers): errors={errors}, p50={p50:.1f}ms, p95={p95:.1f}ms")


if __name__ == "__main__":
    main()
