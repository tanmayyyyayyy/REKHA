"""Measure local in-process assessment endpoint latency using synthetic requests.

Run from backend with: python scripts/phase3c_latency.py
No customer data or repository database is used; SQLite lives in a temp folder.
"""

from __future__ import annotations

import os
import statistics
import sys
import tempfile
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def measure(client, method: str, url: str, *, iterations: int = 80, **kwargs) -> list[float]:
    samples = []
    # Lakshman deliberately caps a demo account at 100 reviews. Keep warm-up
    # plus measured calls below that product limit instead of weakening it.
    for _ in range(5):
        response = getattr(client, method)(url, **kwargs)
        if response.status_code >= 400:
            raise RuntimeError(f"Synthetic request returned {response.status_code}")
    for _ in range(iterations):
        start = time.perf_counter()
        response = getattr(client, method)(url, **kwargs)
        elapsed = (time.perf_counter() - start) * 1000
        if response.status_code >= 400:
            raise RuntimeError(f"Synthetic request returned {response.status_code}")
        samples.append(elapsed)
    return samples


def report(name: str, samples: list[float]) -> None:
    ordered = sorted(samples)
    p95 = ordered[max(0, int(len(ordered) * 0.95) - 1)]
    print(f"{name}: n={len(samples)}, median={statistics.median(samples):.3f} ms, p95={p95:.3f} ms")


def main() -> None:
    with tempfile.TemporaryDirectory(prefix="rekha-phase3c-") as work:
        db_file = (Path(work) / "synthetic.sqlite").as_posix()
        os.environ["DATABASE_URL"] = f"sqlite:///{db_file}"
        os.environ["DEMO_MODE"] = "true"
        os.environ["REKHA_V2_ENABLED"] = "false"

        from fastapi.testclient import TestClient
        import main as app_module

        try:
            with TestClient(app_module.app, client=("127.0.0.1", 54200)) as client:
                check = {"transaction_type": "PAY", "payee_upi_id": "shop@demo", "amount": 1200,
                         "is_new_beneficiary": False}
                report("POST /api/checks", measure(client, "post", "/api/checks", json=check))

                session = client.post("/api/lakshman/sessions").json()["session"]
                headers = {"X-Lakshman-Session": session}
                transfer = {"beneficiary_id": "existing", "amount_minor": 50_000}
                report("POST /api/lakshman/transfers", measure(client, "post", "/api/lakshman/transfers",
                                                                json=transfer, headers=headers))
        finally:
            # Release SQLite's file handle before TemporaryDirectory cleanup on Windows.
            app_module.engine.dispose()


if __name__ == "__main__":
    main()
