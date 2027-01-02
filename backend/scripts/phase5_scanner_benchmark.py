"""Repeatable synthetic text-analysis latency and Python heap measurement."""

from __future__ import annotations

import json
import os
import statistics
import sys
import time
from pathlib import Path
import tracemalloc

os.environ["REKHA_V2_ENABLED"] = "true"
os.environ["REKHA_V2_MULTIMODAL_SCANNER"] = "true"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient
import main


def run(iterations: int = 120) -> dict[str, object]:
    content = (
        "CBI officer says account block ho jayega. Abhi bhejo ₹20,000 to help@okaxis. "
        "Do not share OTP. Confirm through the official app. https://example.org/pay"
    )
    with TestClient(main.app, client=("127.0.0.1", 54380)) as client:
        for _ in range(5):
            client.post("/api/scam-scan", json={"input_type": "message", "content": content}).raise_for_status()
        values: list[float] = []
        tracemalloc.start()
        cpu_before = time.process_time()
        for _ in range(iterations):
            started = time.perf_counter_ns()
            response = client.post("/api/scam-scan", json={"input_type": "message", "content": content})
            response.raise_for_status()
            values.append((time.perf_counter_ns() - started) / 1_000_000)
        cpu_seconds = time.process_time() - cpu_before
        _, peak_bytes = tracemalloc.get_traced_memory()
        tracemalloc.stop()
    ordered = sorted(values)
    p95 = ordered[max(0, int(len(ordered) * .95 + .999999) - 1)]
    return {
        "scope": "local TestClient + regex/URL analysis; fictional message only; no OCR, QR image decoding, NLP model, or network lookup",
        "iterations": iterations,
        "p50_ms": round(statistics.median(ordered), 3),
        "p95_ms": round(p95, 3),
        "process_cpu_seconds": round(cpu_seconds, 4),
        "python_tracemalloc_peak_bytes": peak_bytes,
    }


if __name__ == "__main__":
    print(json.dumps(run(), indent=2))
