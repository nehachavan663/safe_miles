import base64
import hashlib
import hmac
import json
import time
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.models.emergency_delivery import EmergencyAlertDelivery
from app.models.emergency_token import EmergencyAccessToken
from app.models.enums import DeliveryStatus, UserRole
from app.models.user import User
from app.services.delivery_providers import MockSmsProvider, ProviderResult
from app.services.emergency_access_service import read_access
from tests.test_matching_api import login, register_and_login

PASSWORD = "StrongPass1!"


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
            "relationship": "friend",
            "is_primary": True,
        },
        headers=csrf_headers,
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def _sos(client: TestClient, csrf_headers: dict[str, str], message: str = "Need help"):
    return client.post(
        "/api/v1/emergency-alerts",
        json={
            "latitude": 12.9716,
            "longitude": 77.5946,
            "accuracy": 10.0,
            "message": message,
        },
        headers=csrf_headers,
    )


def _make_admin(db_session: Session) -> None:
    admin = User(
        email="ops.admin@example.com",
        username="ops.admin",
        full_name="Ops Admin",
        password_hash=hash_password(PASSWORD),
        role=UserRole.ADMIN,
    )
    db_session.add(admin)
    db_session.commit()


def _capture_tokens(monkeypatch: pytest.MonkeyPatch) -> dict[str, str]:
    issued: dict[str, str] = {}
    real_issue_tokens = read_access.__globals__["issue_tokens"]

    def capture(db: Session, alert: object, contacts: list[object]) -> dict:
        tokens = real_issue_tokens(db, alert, contacts)
        for contact_id, (raw_token, _) in tokens.items():
            issued[str(contact_id)] = raw_token
        return tokens

    monkeypatch.setattr("app.services.emergency_service.issue_tokens", capture)
    return issued


def test_emergency_access_link_is_public_and_revoked_on_resolve(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "SOS_DELIVERY_MODE", "mock")
    issued = _capture_tokens(monkeypatch)
    user = _register(
        client,
        csrf_headers,
        email="access.link@example.com",
        username="access.link",
        full_name="Access Link User",
    )
    _contact(
        client,
        csrf_headers,
        name="Link Contact",
        phone="+919876543300",
        email="link.contact@example.com",
    )
    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    alert_id = created.json()["alert"]["id"]
    raw_token = next(iter(issued.values()))

    public = client.get(f"/api/v1/emergency-access/{raw_token}")
    assert public.status_code == 200, public.text
    body = public.json()
    assert body["alert_id"] == alert_id
    assert body["display_name"] == user["full_name"]
    assert body["latitude"] == "12.971600"
    assert body["is_stale"] is False

    resolved = client.post(
        f"/api/v1/emergency-alerts/{alert_id}/resolve",
        json={"status": "resolved"},
        headers=csrf_headers,
    )
    assert resolved.status_code == 200, resolved.text
    assert client.get(f"/api/v1/emergency-access/{raw_token}").status_code == 404


def test_emergency_access_rejects_unknown_and_expired_tokens(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "SOS_DELIVERY_MODE", "mock")
    issued = _capture_tokens(monkeypatch)
    _register(
        client,
        csrf_headers,
        email="access.expired@example.com",
        username="access.expired",
        full_name="Access Expired User",
    )
    _contact(
        client,
        csrf_headers,
        name="Expired Contact",
        phone="+919876543301",
        email="expired.contact@example.com",
    )
    created = _sos(client, csrf_headers)
    alert_id = uuid.UUID(created.json()["alert"]["id"])
    raw_token = next(iter(issued.values()))

    db_session.execute(
        update(EmergencyAccessToken)
        .where(EmergencyAccessToken.emergency_alert_id == alert_id)
        .values(expires_at=datetime.now(UTC) - timedelta(seconds=1))
    )
    db_session.commit()

    assert client.get("/api/v1/emergency-access/not-a-real-token").status_code == 404
    assert client.get(f"/api/v1/emergency-access/{raw_token}").status_code == 404


def test_disabled_mode_reports_none_without_deliveries(
    client: TestClient,
    csrf_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "SOS_DELIVERY_MODE", "disabled")
    _register(
        client,
        csrf_headers,
        email="disabled.mode@example.com",
        username="disabled.mode",
        full_name="Disabled Mode User",
    )
    _contact(
        client,
        csrf_headers,
        name="Disabled Contact",
        phone="+919876543302",
        email="disabled.contact@example.com",
    )
    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["delivery_mode"] == "disabled"
    assert body["external_delivery"] == "none"
    assert body["deliveries"] == []


def test_live_mode_without_credentials_fails_safely(
    client: TestClient,
    csrf_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "SOS_DELIVERY_MODE", "live")
    monkeypatch.setattr(settings, "SOS_SMS_ENABLED", True)
    monkeypatch.setattr(settings, "SOS_EMAIL_ENABLED", True)
    monkeypatch.setattr(settings, "MSG91_AUTH_KEY", None)
    monkeypatch.setattr(settings, "MSG91_TEMPLATE_ID", None)
    monkeypatch.setattr(settings, "RESEND_API_KEY", None)
    monkeypatch.setattr(settings, "RESEND_FROM_EMAIL", None)
    _register(
        client,
        csrf_headers,
        email="live.no.creds@example.com",
        username="live.no.creds",
        full_name="Live No Creds User",
    )
    _contact(
        client,
        csrf_headers,
        name="No Creds Contact",
        phone="+919876543303",
        email="ncreds.contact@example.com",
    )
    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["delivery_mode"] == "live"
    assert body["external_delivery"] == "failed"
    assert {item["status"] for item in body["deliveries"]} == {"failed"}
    assert {item["failure_code"] for item in body["deliveries"]} == {"missing_credentials"}


def test_admin_monitoring_reports_delivery_counts_and_retries(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "SOS_DELIVERY_MODE", "mock")
    calls = {"sms": 0}

    def flaky_sms(self: MockSmsProvider, target: object) -> ProviderResult:
        calls["sms"] += 1
        if calls["sms"] == 1:
            return ProviderResult(
                accepted=False,
                failure_code="temporary_failure",
                failure_reason="The provider is temporarily unavailable.",
                transient=True,
            )
        return ProviderResult(
            accepted=True,
            provider_message_id="mock-retry-sms",
            status=DeliveryStatus.ACCEPTED,
        )

    monkeypatch.setattr(MockSmsProvider, "send", flaky_sms)
    _register(
        client,
        csrf_headers,
        email="ops.owner@example.com",
        username="ops.owner",
        full_name="Ops Owner",
    )
    _contact(
        client,
        csrf_headers,
        name="Ops Contact",
        phone="+919876543304",
        email="ops.contact@example.com",
    )
    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    alert_id = created.json()["alert"]["id"]

    sms = db_session.scalar(
        select(EmergencyAlertDelivery).where(
            EmergencyAlertDelivery.emergency_alert_id == uuid.UUID(alert_id),
            EmergencyAlertDelivery.channel == "sms",
        )
    )
    assert sms is not None
    assert sms.status == DeliveryStatus.RETRYING
    assert sms.attempt_count == 1
    assert sms.next_retry_at is not None

    _make_admin(db_session)
    login(client, csrf_headers, "ops.admin@example.com")

    monitoring = client.get("/api/v1/admin/emergency-alerts/monitoring")
    assert monitoring.status_code == 200, monitoring.text
    entry = next(item for item in monitoring.json() if item["alert"]["id"] == alert_id)
    assert entry["display_name"] == "Ops Owner"
    assert entry["counts"]["sms"] == 1
    assert entry["counts"]["email"] == 1
    assert entry["counts"]["retrying"] == 1

    retried = client.post(
        f"/api/v1/admin/emergency-alerts/{alert_id}/retry",
        headers=csrf_headers,
    )
    assert retried.status_code == 200, retried.text
    assert retried.json()["requeued"] >= 1

    db_session.expire_all()
    deliveries = list(
        db_session.scalars(
            select(EmergencyAlertDelivery).where(
                EmergencyAlertDelivery.emergency_alert_id == uuid.UUID(alert_id)
            )
        ).all()
    )
    assert len(deliveries) == 2
    sms = next(item for item in deliveries if item.channel == "sms")
    assert sms.status == DeliveryStatus.ACCEPTED
    assert sms.attempt_count == 2
    assert sms.provider_message_id == "mock-retry-sms"


def test_delivery_webhook_marks_delivered_and_is_idempotent(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "SOS_DELIVERY_MODE", "mock")
    secret = "test-resend-webhook-secret"
    monkeypatch.setattr(settings, "RESEND_WEBHOOK_SECRET", secret)
    _register(
        client,
        csrf_headers,
        email="webhook.owner@example.com",
        username="webhook.owner",
        full_name="Webhook Owner",
    )
    _contact(
        client,
        csrf_headers,
        name="Webhook Contact",
        phone="+919876543305",
        email="webhook.contact@example.com",
    )
    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text

    email_delivery = db_session.scalar(
        select(EmergencyAlertDelivery).where(
            EmergencyAlertDelivery.emergency_alert_id == uuid.UUID(created.json()["alert"]["id"]),
            EmergencyAlertDelivery.channel == "email",
        )
    )
    assert email_delivery is not None
    message_id = email_delivery.provider_message_id
    assert message_id

    payload = json.dumps(
        {
            "type": "email.delivered",
            "data": {"email_id": message_id},
        }
    ).encode("utf-8")
    event_id = "evt_webhook_delivered_1"
    timestamp = str(int(time.time()))
    signed = f"{event_id}.{timestamp}.".encode() + payload
    signature = base64.b64encode(
        hmac.new(secret.encode("utf-8"), signed, hashlib.sha256).digest()
    ).decode("utf-8")
    headers = {
        "svix-id": event_id,
        "svix-timestamp": timestamp,
        "svix-signature": f"v1,{signature}",
        "content-type": "application/json",
    }

    first = client.post(
        "/api/v1/emergency-delivery/webhooks/resend",
        content=payload,
        headers=headers,
    )
    assert first.status_code == 200, first.text
    assert first.json()["status"] == "applied"

    db_session.expire_all()
    updated = db_session.get(EmergencyAlertDelivery, email_delivery.id)
    assert updated is not None
    assert updated.status == DeliveryStatus.DELIVERED
    assert updated.delivered_at is not None

    second = client.post(
        "/api/v1/emergency-delivery/webhooks/resend",
        content=payload,
        headers=headers,
    )
    assert second.status_code == 200, second.text
    assert second.json()["status"] == "ignored"


def test_webhook_is_unavailable_without_secret(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "RESEND_WEBHOOK_SECRET", None)
    response = client.post(
        "/api/v1/emergency-delivery/webhooks/resend",
        content=b"{}",
        headers={"content-type": "application/json"},
    )
    assert response.status_code == 503


def test_non_admin_cannot_read_monitoring_or_retry(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    _register(
        client,
        csrf_headers,
        email="not.admin@example.com",
        username="not.admin",
        full_name="Not Admin",
    )
    assert client.get("/api/v1/admin/emergency-alerts/monitoring").status_code == 403
    assert (
        client.post(
            f"/api/v1/admin/emergency-alerts/{uuid.uuid4()}/retry",
            headers=csrf_headers,
        ).status_code
        == 403
    )
    assert (
        client.get("/api/v1/admin/emergency-alerts/monitoring").json()["detail"]
        == "Administrator access is required."
    )
