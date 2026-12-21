import io
import json
import re
import uuid
from datetime import UTC, datetime, timedelta
from urllib.error import HTTPError

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.models.emergency_delivery import EmergencyAlertDelivery
from app.models.enums import DeliveryStatus, UserRole
from app.models.trusted_contact import TrustedContact
from app.models.user import User
from app.services import delivery_providers
from tests.test_matching_api import login, register_and_login

PASSWORD = "StrongPass1!"


class _FakeResponse:
    def __init__(self, payload: dict[str, object]) -> None:
        self._body = json.dumps(payload).encode("utf-8")

    def read(self) -> bytes:
        return self._body

    def __enter__(self) -> "_FakeResponse":
        return self

    def __exit__(self, *args: object) -> bool:
        return False


def _register(
    client: TestClient,
    csrf_headers: dict[str, str],
    *,
    email: str,
    username: str,
    full_name: str = "SOS User",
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


def _sos(
    client: TestClient,
    csrf_headers: dict[str, str],
    *,
    latitude: float = 12.9716123456,
    longitude: float = 77.6412987654,
    message: str = "Need urgent help near the station",
):
    return client.post(
        "/api/v1/emergency-alerts",
        json={
            "latitude": latitude,
            "longitude": longitude,
            "accuracy": 18.126789,
            "message": message,
        },
        headers=csrf_headers,
    )


def _enable_live_sendliberty(
    monkeypatch: pytest.MonkeyPatch,
    *,
    api_key: str | None = "sl_test_key_not_real",
    from_email: str | None = "Safe Miles <safety@test.example>",
) -> None:
    monkeypatch.setattr(settings, "SOS_DELIVERY_MODE", "live")
    monkeypatch.setattr(settings, "SOS_EMAIL_PROVIDER", "sendliberty")
    monkeypatch.setattr(settings, "SOS_EMAIL_ENABLED", True)
    monkeypatch.setattr(settings, "SOS_SMS_PROVIDER", "msg91")
    monkeypatch.setattr(settings, "SOS_SMS_ENABLED", False)
    monkeypatch.setattr(settings, "SENDLIBERTY_API_KEY", api_key)
    monkeypatch.setattr(settings, "SENDLIBERTY_FROM_EMAIL", from_email)
    monkeypatch.setattr(settings, "MSG91_AUTH_KEY", "test_msg91_key")
    monkeypatch.setattr(settings, "MSG91_TEMPLATE_ID", "test_template")
    monkeypatch.setattr(settings, "RESEND_API_KEY", None)
    monkeypatch.setattr(settings, "RESEND_FROM_EMAIL", None)
    monkeypatch.setattr(settings, "SOS_DELIVERY_MAX_ATTEMPTS", 3)


def _ensure_no_network(monkeypatch: pytest.MonkeyPatch) -> None:
    def unexpected_urlopen(*args: object, **kwargs: object) -> object:
        raise AssertionError("No provider network call should be made in this test")

    monkeypatch.setattr(delivery_providers, "urlopen", unexpected_urlopen)


def _make_admin(db_session: Session) -> None:
    admin = User(
        email="sendliberty.admin@example.com",
        username="sendliberty.admin",
        full_name="Sendliberty Admin",
        password_hash=hash_password(PASSWORD),
        role=UserRole.ADMIN,
    )
    db_session.add(admin)
    db_session.commit()


def _headers(request: object) -> dict[str, str]:
    return {
        str(key).lower(): str(value)
        for key, value in request.header_items()  # type: ignore[attr-defined]
    }


def test_sendliberty_emails_each_valid_trusted_contact_and_defers_sms(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _enable_live_sendliberty(monkeypatch)
    captured: list[object] = []

    def fake_urlopen(request: object, timeout: float) -> _FakeResponse:
        assert timeout == settings.SOS_HTTP_TIMEOUT_SECONDS
        captured.append(request)
        return _FakeResponse(
            {
                "success": True,
                "messageId": f"sl-msg-{len(captured)}",
                "debug": {"health": "good", "warnings": 0, "issues": []},
            }
        )

    monkeypatch.setattr(delivery_providers, "urlopen", fake_urlopen)
    _register(
        client,
        csrf_headers,
        email="sendliberty.owner@example.com",
        username="sendliberty.owner",
        full_name="Asha Sendliberty",
    )
    _contact(
        client,
        csrf_headers,
        name="Meera Contact",
        phone="+919876543501",
        email="meera.sendliberty@example.com",
    )
    _contact(
        client,
        csrf_headers,
        name="Ravi Contact",
        phone="+919876543502",
        email="ravi.sendliberty@example.com",
    )

    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["delivery_mode"] == "live"
    assert body["external_delivery"] == "accepted"
    assert len(body["deliveries"]) == 2
    assert {item["channel"] for item in body["deliveries"]} == {"email"}
    assert {item["provider"] for item in body["deliveries"]} == {"sendliberty"}
    assert {item["status"] for item in body["deliveries"]} == {"accepted"}
    assert {item["attempt_count"] for item in body["deliveries"]} == {1}

    assert len(captured) == 2
    assert {request.full_url for request in captured} == {  # type: ignore[attr-defined]
        "https://sendliberty.com/api/send"
    }
    recipients: set[str] = set()
    for request in captured:
        assert request.get_method() == "POST"  # type: ignore[attr-defined]
        headers = _headers(request)
        assert headers["authorization"] == "Bearer sl_test_key_not_real"
        assert headers["content-type"] == "application/json"
        payload = json.loads(request.data.decode("utf-8"))  # type: ignore[attr-defined]
        assert payload["from"] == "Safe Miles <safety@test.example>"
        assert isinstance(payload["to"], str)
        recipients.add(payload["to"])
        assert "Asha Sendliberty" in payload["subject"]
        text = payload["text"]
        assert "Asha Sendliberty" in text
        assert "Need urgent help near the station" in text
        assert "12.971612, 77.641299" in text
        assert (
            "https://www.google.com/maps/search/?api=1&query=12.971612,77.641299"
            in text
        )
        assert re.search(r"Alert time: \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} UTC", text)
        assert "http://localhost:5173/emergency/" in text
        assert "https://www.google.com/maps" in payload["html"]
    assert recipients == {
        "meera.sendliberty@example.com",
        "ravi.sendliberty@example.com",
    }

    alert_id = uuid.UUID(body["alert"]["id"])
    stored = list(
        db_session.scalars(
            select(EmergencyAlertDelivery).where(
                EmergencyAlertDelivery.emergency_alert_id == alert_id
            )
        ).all()
    )
    assert len(stored) == 2
    assert all(item.provider == "sendliberty" for item in stored)
    assert all(item.status == DeliveryStatus.ACCEPTED for item in stored)
    assert {item.provider_message_id for item in stored} == {"sl-msg-1", "sl-msg-2"}

    config = client.get("/api/v1/emergency-alerts/config")
    assert config.status_code == 200, config.text
    config_body = config.json()
    assert config_body["delivery_mode"] == "live"
    assert config_body["email_provider"] == "sendliberty"
    assert config_body["email_enabled"] is True
    assert config_body["email_credentials_configured"] is True
    assert config_body["email_delivery_ready"] is True
    assert config_body["sms_enabled"] is False
    assert config_body["sms_delivery_ready"] is False


def test_sendliberty_missing_api_credentials_fails_safely(
    client: TestClient,
    csrf_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _enable_live_sendliberty(monkeypatch, api_key=None)
    _ensure_no_network(monkeypatch)
    _register(
        client,
        csrf_headers,
        email="sendliberty.nocreds@example.com",
        username="sendliberty.nocreds",
    )
    _contact(
        client,
        csrf_headers,
        name="No Creds Contact",
        phone="+919876543503",
        email="nocreds.contact@example.com",
    )

    config = client.get("/api/v1/emergency-alerts/config").json()
    assert config["email_provider"] == "sendliberty"
    assert config["email_credentials_configured"] is False
    assert config["email_delivery_ready"] is False

    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["external_delivery"] == "failed"
    assert len(body["deliveries"]) == 1
    delivery = body["deliveries"][0]
    assert delivery["status"] == "failed"
    assert delivery["failure_code"] == "missing_credentials"
    assert "Sendliberty credentials" in delivery["failure_reason"]
    assert client.get("/api/v1/emergency-alerts/me").json()[0]["id"] == body["alert"]["id"]


def test_sendliberty_skips_contacts_without_email(
    client: TestClient,
    csrf_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _enable_live_sendliberty(monkeypatch)
    sent_recipients: list[str] = []

    def fake_urlopen(request: object, timeout: float) -> _FakeResponse:
        payload = json.loads(request.data.decode("utf-8"))  # type: ignore[attr-defined]
        sent_recipients.append(payload["to"])
        return _FakeResponse({"success": True, "messageId": "sl-valid-only"})

    monkeypatch.setattr(delivery_providers, "urlopen", fake_urlopen)
    _register(
        client,
        csrf_headers,
        email="sendliberty.missing@example.com",
        username="sendliberty.missing",
    )
    _contact(
        client,
        csrf_headers,
        name="No Email Contact",
        phone="+919876543504",
        email=None,
    )
    _contact(
        client,
        csrf_headers,
        name="Valid Email Contact",
        phone="+919876543505",
        email="valid.sendliberty@example.com",
    )
    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    assert created.json()["external_delivery"] == "accepted"
    assert [item["contact_name"] for item in created.json()["deliveries"]] == [
        "Valid Email Contact"
    ]
    assert sent_recipients == ["valid.sendliberty@example.com"]

    _register(
        client,
        csrf_headers,
        email="sendliberty.noemails@example.com",
        username="sendliberty.noemails",
    )
    _contact(
        client,
        csrf_headers,
        name="Only No Email",
        phone="+919876543506",
        email=None,
    )
    no_email = _sos(client, csrf_headers)
    assert no_email.status_code == 201, no_email.text
    assert no_email.json()["external_delivery"] == "unavailable"
    assert no_email.json()["deliveries"] == []


def test_sendliberty_invalid_recipient_email_is_not_sent(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _enable_live_sendliberty(monkeypatch)
    _ensure_no_network(monkeypatch)
    _register(
        client,
        csrf_headers,
        email="sendliberty.invalid@example.com",
        username="sendliberty.invalid",
    )
    contact_id = _contact(
        client,
        csrf_headers,
        name="Broken Email Contact",
        phone="+919876543507",
        email="placeholder@example.com",
    )
    contact = db_session.get(TrustedContact, uuid.UUID(contact_id))
    assert contact is not None
    contact.email = "not-an-email"
    db_session.commit()

    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["external_delivery"] == "failed"
    assert body["deliveries"][0]["status"] == "failed"
    assert body["deliveries"][0]["failure_code"] == "invalid_recipient"
    assert client.get("/api/v1/emergency-alerts/me").json()[0]["id"] == body["alert"]["id"]


def test_sendliberty_authentication_failure_is_permanent_and_safe(
    client: TestClient,
    csrf_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _enable_live_sendliberty(monkeypatch)

    def reject_auth(request: object, timeout: float) -> object:
        raise HTTPError(
            "https://sendliberty.com/api/send",
            401,
            "Unauthorized",
            {},
            io.BytesIO(b'{"message":"Invalid or revoked API key"}'),
        )

    monkeypatch.setattr(delivery_providers, "urlopen", reject_auth)
    _register(
        client,
        csrf_headers,
        email="sendliberty.auth@example.com",
        username="sendliberty.auth",
    )
    _contact(
        client,
        csrf_headers,
        name="Auth Failure Contact",
        phone="+919876543508",
        email="auth.failure@example.com",
    )

    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["external_delivery"] == "failed"
    assert body["deliveries"][0]["status"] == "failed"
    assert body["deliveries"][0]["failure_code"] == "provider_rejected"
    assert body["deliveries"][0]["failure_reason"] == "Invalid or revoked API key"
    assert body["deliveries"][0]["next_retry_at"] is None
    assert "sl_test_key_not_real" not in created.text
    assert client.get("/api/v1/emergency-alerts/me").json()[0]["id"] == body["alert"]["id"]


def test_sendliberty_timeout_is_recorded_as_retrying_then_retry_succeeds(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _enable_live_sendliberty(monkeypatch)
    calls = {"count": 0}

    def first_timeout_then_success(request: object, timeout: float) -> _FakeResponse:
        calls["count"] += 1
        if calls["count"] == 1:
            raise TimeoutError("timed out")
        return _FakeResponse({"success": True, "messageId": "sl-retry-success"})

    monkeypatch.setattr(delivery_providers, "urlopen", first_timeout_then_success)
    _register(
        client,
        csrf_headers,
        email="sendliberty.timeout@example.com",
        username="sendliberty.timeout",
    )
    _contact(
        client,
        csrf_headers,
        name="Timeout Contact",
        phone="+919876543509",
        email="timeout.contact@example.com",
    )

    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    body = created.json()
    delivery = body["deliveries"][0]
    assert body["external_delivery"] == "queued"
    assert delivery["status"] == "retrying"
    assert delivery["failure_code"] == "provider_unavailable"
    assert delivery["failure_reason"] == "The Sendliberty request timed out."
    assert delivery["attempt_count"] == 1
    assert delivery["next_retry_at"] is not None

    alert_id = uuid.UUID(body["alert"]["id"])
    stored = db_session.scalar(
        select(EmergencyAlertDelivery).where(
            EmergencyAlertDelivery.emergency_alert_id == alert_id
        )
    )
    assert stored is not None
    assert stored.status == DeliveryStatus.RETRYING

    _make_admin(db_session)
    login(client, csrf_headers, "sendliberty.admin@example.com")
    retried = client.post(
        f"/api/v1/admin/emergency-alerts/{alert_id}/retry",
        headers=csrf_headers,
    )
    assert retried.status_code == 200, retried.text
    assert retried.json()["requeued"] == 1
    assert calls["count"] == 2

    db_session.expire_all()
    stored = db_session.scalar(
        select(EmergencyAlertDelivery).where(
            EmergencyAlertDelivery.emergency_alert_id == alert_id
        )
    )
    assert stored is not None
    assert stored.status == DeliveryStatus.ACCEPTED
    assert stored.attempt_count == 2
    assert stored.provider_message_id == "sl-retry-success"
    assert stored.failure_code is None
    assert stored.failure_reason is None


def test_sendliberty_server_error_is_retryable_and_keeps_alert(
    client: TestClient,
    csrf_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _enable_live_sendliberty(monkeypatch)
    monkeypatch.setattr(settings, "SOS_DELIVERY_MAX_ATTEMPTS", 1)

    def server_error(request: object, timeout: float) -> object:
        raise HTTPError(
            "https://sendliberty.com/api/send",
            503,
            "Service Unavailable",
            {},
            io.BytesIO(b'{"message":"Gmail upstream unavailable"}'),
        )

    monkeypatch.setattr(delivery_providers, "urlopen", server_error)
    _register(
        client,
        csrf_headers,
        email="sendliberty.server@example.com",
        username="sendliberty.server",
    )
    _contact(
        client,
        csrf_headers,
        name="Server Error Contact",
        phone="+919876543510",
        email="server.error@example.com",
    )

    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["external_delivery"] == "failed"
    delivery = body["deliveries"][0]
    assert delivery["status"] == "failed"
    assert delivery["failure_code"] == "provider_unavailable"
    assert "Gmail upstream unavailable" in delivery["failure_reason"]
    assert delivery["next_retry_at"] is None
    assert client.get("/api/v1/emergency-alerts/active").json()["alert"]["id"] == body["alert"]["id"]


def test_sendliberty_unconfirmed_response_without_message_id_is_not_accepted(
    client: TestClient,
    csrf_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _enable_live_sendliberty(monkeypatch)

    def malformed_success(request: object, timeout: float) -> _FakeResponse:
        return _FakeResponse({"success": True})

    monkeypatch.setattr(delivery_providers, "urlopen", malformed_success)
    _register(
        client,
        csrf_headers,
        email="sendliberty.nomsgid@example.com",
        username="sendliberty.nomsgid",
    )
    _contact(
        client,
        csrf_headers,
        name="No Message Id Contact",
        phone="+919876543511",
        email="nomsgid.contact@example.com",
    )

    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    delivery = created.json()["deliveries"][0]
    assert delivery["status"] == "retrying"
    assert delivery["failure_code"] == "missing_provider_id"
    assert created.json()["external_delivery"] == "queued"


def test_sendliberty_disabled_mode_does_not_send_or_call_provider(
    client: TestClient,
    csrf_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _enable_live_sendliberty(monkeypatch)
    monkeypatch.setattr(settings, "SOS_DELIVERY_MODE", "disabled")
    _ensure_no_network(monkeypatch)
    _register(
        client,
        csrf_headers,
        email="sendliberty.disabled@example.com",
        username="sendliberty.disabled",
    )
    _contact(
        client,
        csrf_headers,
        name="Disabled Contact",
        phone="+919876543512",
        email="disabled.sendliberty@example.com",
    )

    config = client.get("/api/v1/emergency-alerts/config").json()
    assert config["delivery_mode"] == "disabled"
    assert config["email_provider"] == "sendliberty"
    assert config["email_delivery_ready"] is False
    assert config["sms_enabled"] is False
    assert config["sms_delivery_ready"] is False

    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    assert created.json()["external_delivery"] == "none"
    assert created.json()["deliveries"] == []
    assert client.get("/api/v1/emergency-alerts/me").json()[0]["id"] == created.json()["alert"]["id"]


def test_sendliberty_rate_limit_respects_retry_after_header(
    client: TestClient,
    csrf_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _enable_live_sendliberty(monkeypatch)

    def rate_limited(request: object, timeout: float) -> object:
        raise HTTPError(
            "https://sendliberty.com/api/send",
            429,
            "Too Many Requests",
            {"Retry-After": "120"},
            io.BytesIO(b'{"message":"Gmail sender burst limit reached"}'),
        )

    monkeypatch.setattr(delivery_providers, "urlopen", rate_limited)
    _register(
        client,
        csrf_headers,
        email="sendliberty.ratelimit@example.com",
        username="sendliberty.ratelimit",
    )
    _contact(
        client,
        csrf_headers,
        name="Rate Limit Contact",
        phone="+919876543513",
        email="ratelimit.contact@example.com",
    )

    before = datetime.now(UTC)
    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    delivery = created.json()["deliveries"][0]
    assert delivery["status"] == "retrying"
    assert delivery["failure_code"] == "provider_rate_limit"
    assert "burst limit" in delivery["failure_reason"]
    retry_at = datetime.fromisoformat(delivery["next_retry_at"])
    assert retry_at >= before + timedelta(seconds=110)
    assert retry_at <= datetime.now(UTC) + timedelta(seconds=130)
