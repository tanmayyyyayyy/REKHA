"""Simulate live bank-feed events into REKHA for local demo/testing."""

import os
import sys
import httpx

BASE_URL = os.getenv("REKHA_API_URL", "http://localhost:8000")
USERNAME = os.getenv("REKHA_ADMIN_USER", "admin")
PASSWORD = os.getenv("REKHA_ADMIN_PASS", "admin123")


def main() -> int:
    with httpx.Client(base_url=BASE_URL, timeout=10.0) as client:
        login = client.post("/api/auth/login", json={"username": USERNAME, "password": PASSWORD})
        if login.status_code != 200:
            print(f"Login failed ({login.status_code}): {login.text}")
            return 1
        token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        load = client.post("/api/bank-feed/load-coercion", headers=headers)
        print("Loaded bank feed:", load.status_code, load.json())

        check = client.post(
            "/api/checks",
            headers=headers,
            json={
                "transaction_type": "PAY",
                "payee_upi_id": "friend@okicici",
                "amount": 500,
                "is_new_beneficiary": False,
                "active_unknown_call": False,
                "told_keep_secret": False,
                "asked_screen_share": False,
            },
        )
        print("Payment check result:", check.status_code, check.json().get("dont_pay_yet"), check.json().get("reason_codes"))
    return 0


if __name__ == "__main__":
    sys.exit(main())

