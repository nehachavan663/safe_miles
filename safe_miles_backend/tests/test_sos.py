import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.rate_limit import _windows
from app.models.emergency_delivery import EmergencyAlertDelivery
from app.models.emergency_token import EmergencyAccessToken
from app.models.enums import DeliveryStatus
from app.services.delivery_providers import MockSmsProvider, ProviderResult
from app.services.emergency_access_service import EmergencyAccessError, read_access
from tests.test_matching_api import login, register_and_login


def _register(
    client: TestClient,
    csrf_headers: dict[str, str],
    *,
    email: str,
    username: str,
    full_name: str,
) -> dict[str, object]:
    return register_and_login(
        client,
        csrf_headers,
        email=email,
        username=username,
        full_name=full_name,
        gender="woman",
    )


def _contact(
    client: TestClient,
    csrf_headers: dict[str, str],
    *,
    name: str,
    phone: str,
    email: str | None,
) -> str:
    response = client.post(
        "/api/v1/trusted-contacts",
        json={
            "name": name,
            "phone": phone,
            "email": email,
            "relationship": "sister",
            "is_primary": True,
        },
        headers=csrf_headers,
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def _sos(
    client: TestClient,
    csrf_headers: dict[str, str],
    *,
    message: str = "Need help",
    headers: dict[str, str] | None = None,
) -> object:
    request_headers = dict(csrf_headers)
    request_headers.update(headers or {})
    return client.post(
        "/api/v1/emergency-alerts",
        json={
            "latitude": 12.9716,
            "longitude": 77.5946,
            "accuracy": 12.5,
            "message": message,
        },
        headers=request_headers,
    )


def test_sos_requires_authentication(client: TestClient, csrf_headers: dict[str, str]) -> None:
    _register(
        client,
        csrf_headers,
        email="sos.auth@example.com",
        username="sos.auth",
        full_name="SOS Auth User",
    )
    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text

    client.cookies.clear()
    unauthenticated = client.post(
        "/api/v1/emergency-alerts",
        json={"latitude": 12.9716, "longitude": 77.5946},
        headers=csrf_headers,
    )
    assert unauthenticated.status_code in (401, 403)


def test_sos_alert_is_owner_scoped(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    _register(
        client,
        csrf_headers,
        email="sos.owner@example.com",
        username="sos.owner",
        full_name="SOS Owner",
    )
    created = _sos(client, csrf_headers)
    alert_id = created.json()["alert"]["id"]

    _register(
        client,
        csrf_headers,
        email="sos.other@example.com",
        username="sos.other",
        full_name="SOS Other",
    )
    assert client.get("/api/v1/emergency-alerts/active").json() is None
    assert client.get("/api/v1/emergency-alerts/me").json() == []
    assert client.get(f"/api/v1/emergency-alerts/{alert_id}").status_code == 404
    assert client.get(f"/api/v1/emergency-alerts/{alert_id}/deliveries").status_code == 404
    assert client.get(f"/api/v1/emergency-alerts/{alert_id}/location").status_code == 404
    resolve = client.post(
        f"/api/v1/emergency-alerts/{alert_id}/resolve",
        json={"status": "resolved"},
        headers=csrf_headers,
    )
    assert resolve.status_code == 404


def test_duplicate_active_sos_alert_is_rejected(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    _register(
        client,
        csrf_headers,
        email="sos.duplicate@example.com",
        username="sos.duplicate",
        full_name="SOS Duplicate User",
    )
    assert _sos(client, csrf_headers).status_code == 201
    duplicate = _sos(client, csrf_headers, message="Again")
    assert duplicate.status_code == 409


def test_sos_location_validation(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    _register(
        client,
        csrf_headers,
        email="sos.location@example.com",
        username="sos.location",
        full_name="SOS Location User",
    )
    incomplete = client.post(
        "/api/v1/emergency-alerts",
        json={"latitude": 12.9716},
        headers=csrf_headers,
    )
    assert incomplete.status_code == 400

    invalid = client.post(
        "/api/v1/emergency-alerts",
        json={"latitude": 120, "longitude": 77.5946},
        headers=csrf_headers,
    )
    assert invalid.status_code == 422

    created = _sos(client, csrf_headers)
    body = created.json()
    assert body["location_available"] is True
    assert body["is_stale"] is False
    assert body["alert"]["location_accuracy"] == "12.50"


def test_mock_delivery_records_and_channels_fail_independently(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "SOS_DELIVERY_MODE", "mock")
    _register(
        client,
        csrf_headers,
        email="sos.delivery@example.com",
        username="sos.delivery",
        full_name="SOS Delivery User",
    )
    _contact(
        client,
        csrf_headers,
        name="Asha Contact",
        phone="+919876543210",
        email="asha@example.com",
    )
    created = _sos(client, csrf_headers)
    body = created.json()
    assert created.status_code == 201, created.text
    assert body["delivery_mode"] == "mock"
    assert body["external_delivery"] == "accepted"
    assert len(body["deliveries"]) == 2
    assert {item["channel"] for item in body["deliveries"]} == {"sms", "email"}
    assert all(item["status"] == "accepted" for item in body["deliveries"])
    assert all(item["attempt_count"] == 1 for item in body["deliveries"])
    assert all("provider_message_id" not in item for item in body["deliveries"])
    assert all(
        item.provider_message_id is not None
        for item in db_session.scalars(select(EmergencyAlertDelivery)).all()
    )
    assert all("asha@example.com" not in item["recipient"] for item in body["deliveries"])
    assert all("9876543210" not in item["recipient"] for item in body["deliveries"])
    assert all("http" not in str(item) for item in body["deliveries"])

    alert_id = body["alert"]["id"]
    active = client.get("/api/v1/emergency-alerts/active").json()
    assert active["alert"]["id"] == alert_id
    assert active["external_delivery"] == "accepted"
    assert active["location"]["available"] is True
    assert active["access"]["issued"] == 1
    assert active["access"]["active"] == 1
    assert len(client.get(f"/api/v1/emergency-alerts/{alert_id}/deliveries").json()) == 2
    assert client.get(f"/api/v1/emergency-alerts/{alert_id}/location").json()["available"] is True
    assert db_session.scalar(
        select(func.count()).select_from(EmergencyAlertDelivery)
    ) == 2

    def reject_sms(self: MockSmsProvider, target: object) -> ProviderResult:
        return ProviderResult(
            accepted=False,
            failure_code="sms_rejected",
            failure_reason="SMS provider rejected the message.",
        )

    monkeypatch.setattr(MockSmsProvider, "send", reject_sms)
    _register(
        client,
        csrf_headers,
        email="sos.partial@example.com",
        username="sos.partial",
        full_name="SOS Partial User",
    )
    _contact(
        client,
        csrf_headers,
        name="Ravi Contact",
        phone="+919876543211",
        email="ravi@example.com",
    )
    partial = _sos(client, csrf_headers)
    assert partial.status_code == 201, partial.text
    assert partial.json()["external_delivery"] == "partial"
    statuses = {item["channel"]: item["status"] for item in partial.json()["deliveries"]}
    assert statuses["sms"] == "failed"
    assert statuses["email"] == "accepted"
    assert partial.json()["deliveries"][0]["failure_code"] == "sms_rejected"


def test_sos_idempotency_does_not_duplicate_deliveries(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "SOS_DELIVERY_MODE", "mock")
    _register(
        client,
        csrf_headers,
        email="sos.idempotent@example.com",
        username="sos.idempotent",
        full_name="SOS Idempotent User",
    )
    _contact(
        client,
        csrf_headers,
        name="Meera Contact",
        phone="+919876543212",
        email="meera@example.com",
    )
    key = "sos-idempotency-key-2026"
    first = _sos(client, csrf_headers, headers={"Idempotency-Key": key})
    assert first.status_code == 201, first.text
    first_body = first.json()
    assert first_body["external_delivery"] == "accepted"

    second = _sos(client, csrf_headers, headers={"Idempotency-Key": key})
    assert second.status_code == 201, second.text
    replay = second.json()
    assert replay["alert"]["id"] == first_body["alert"]["id"]
    assert replay["in_app_notifications_created"] == 0
    assert len(replay["deliveries"]) == 2
    assert all(item["status"] == "accepted" for item in replay["deliveries"])
    assert db_session.scalar(
        select(func.count()).select_from(EmergencyAlertDelivery)
    ) == 2

    _register(
        client,
        csrf_headers,
        email="sos.keyconflict@example.com",
        username="sos.keyconflict",
        full_name="SOS Key Conflict User",
    )
    conflict = _sos(client, csrf_headers, headers={"Idempotency-Key": key})
    assert conflict.status_code == 409


def test_sos_rate_limit_is_enforced(
    client: TestClient,
    csrf_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _windows.clear()
    monkeypatch.setattr(settings, "SOS_RATE_LIMIT_PER_MINUTE", 1)
    _register(
        client,
        csrf_headers,
        email="sos.ratelimit@example.com",
        username="sos.ratelimit",
        full_name="SOS Rate Limit User",
    )
    assert _sos(client, csrf_headers).status_code == 201
    limited = _sos(client, csrf_headers, message="Second")
    assert limited.status_code == 429
    assert limited.json()["detail"] == "Too many emergency alerts. Try again shortly."
    _windows.clear()


def test_sos_resolution_revokes_access_tokens(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "SOS_DELIVERY_MODE", "mock")
    issued: dict[str, str] = {}
    real_issue_tokens = read_access.__globals__["issue_tokens"]

    def capture_tokens(db: Session, alert: object, contacts: list[object]) -> dict:
        tokens = real_issue_tokens(db, alert, contacts)
        for contact_id, (raw_token, _) in tokens.items():
            issued[str(contact_id)] = raw_token
        return tokens

    monkeypatch.setattr(
        "app.services.emergency_service.issue_tokens", capture_tokens
    )
    user = _register(
        client,
        csrf_headers,
        email="sos.resolve@example.com",
        username="sos.resolve",
        full_name="SOS Resolve User",
    )
    _contact(
        client,
        csrf_headers,
        name="Anu Contact",
        phone="+919876543213",
        email="anu@example.com",
    )
    created = _sos(client, csrf_headers)
    alert_id = created.json()["alert"]["id"]
    raw_token = next(iter(issued.values()))
    access = read_access(db_session, raw_token)
    assert access.alert_id == uuid.UUID(alert_id)
    assert access.display_name == user["full_name"]

    resolved = client.post(
        f"/api/v1/emergency-alerts/{alert_id}/resolve",
        json={"status": "resolved"},
        headers=csrf_headers,
    )
    assert resolved.status_code == 200, resolved.text
    assert client.get("/api/v1/emergency-alerts/active").json() is None
    with pytest.raises(EmergencyAccessError):
        read_access(db_session, raw_token)


def test_sos_access_token_expiry_is_enforced(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "SOS_DELIVERY_MODE", "mock")
    issued: dict[str, str] = {}
    real_issue_tokens = read_access.__globals__["issue_tokens"]

    def capture_tokens(db: Session, alert: object, contacts: list[object]) -> dict:
        tokens = real_issue_tokens(db, alert, contacts)
        for contact_id, (raw_token, _) in tokens.items():
            issued[str(contact_id)] = raw_token
        return tokens

    monkeypatch.setattr(
        "app.services.emergency_service.issue_tokens", capture_tokens
    )
    _register(
        client,
        csrf_headers,
        email="sos.expiry@example.com",
        username="sos.expiry",
        full_name="SOS Expiry User",
    )
    _contact(
        client,
        csrf_headers,
        name="Nisha Contact",
        phone="+919876543214",
        email="nisha@example.com",
    )
    created = _sos(client, csrf_headers)
    alert_id = uuid.UUID(created.json()["alert"]["id"])
    raw_token = next(iter(issued.values()))

    db_session.execute(
        update(EmergencyAccessToken)
        .where(EmergencyAccessToken.emergency_alert_id == alert_id)
        .values(expires_at=datetime.now(timezone.utc) - timedelta(seconds=1))
    )
    db_session.commit()

    with pytest.raises(EmergencyAccessError):
        read_access(db_session, raw_token)


def test_sos_alert_survives_unexpected_dispatch_error(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "SOS_DELIVERY_MODE", "mock")
    _register(
        client,
        csrf_headers,
        email="sos.dispatch@example.com",
        username="sos.dispatch",
        full_name="SOS Dispatch User",
    )
    _contact(
        client,
        csrf_headers,
        name="Ravi Contact",
        phone="+919876543215",
        email="ravi@example.com",
    )

    def explode(*args: object, **kwargs: object) -> str:
        raise RuntimeError("dispatch crashed")

    monkeypatch.setattr(
        "app.services.emergency_service.dispatch_delivery_records", explode
    )
    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["external_delivery"] == "queued"
    assert all(
        item["status"] == DeliveryStatus.QUEUED.value
        for item in body["deliveries"]
    )
    assert (
        db_session.scalar(
            select(func.count())
            .select_from(EmergencyAlertDelivery)
            .where(
                EmergencyAlertDelivery.emergency_alert_id
                == uuid.UUID(body["alert"]["id"])
            )
        )
        == 2
    )
