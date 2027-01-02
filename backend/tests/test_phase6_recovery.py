import uuid

from fastapi.testclient import TestClient

import main
from rekha_engine.auth import create_sandbox_token


def test_auth_verify_returns_only_current_uid_and_role():
    uid = "recovery-test-" + uuid.uuid4().hex[:8]
    token = create_sandbox_token(uid, "payer")
    with TestClient(main.app, client=("127.0.0.1", 54380)) as client:
        denied = client.get("/api/auth/verify")
        verified = client.get("/api/auth/verify", headers={"Authorization": "Bearer " + token})
    assert denied.status_code == 401
    assert verified.status_code == 200
    assert verified.json() == {"uid": uid, "role": "payer"}


def test_auth_verify_rejects_expired_or_invalid_token():
    with TestClient(main.app, client=("127.0.0.1", 54381)) as client:
        response = client.get("/api/auth/verify", headers={"Authorization": "Bearer not-a-token"})
    assert response.status_code == 401
