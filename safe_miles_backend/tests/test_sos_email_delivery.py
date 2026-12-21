import io
import json
import re
import uuid
from urllib.error import HTTPError

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.emergency_delivery import EmergencyAlertDelivery
from app.models.enums import DeliveryStatus
from app.models.trusted_contact import TrustedContact
from app.services import delivery_providers
from app.services.delivery_providers import (
    DeliveryTarget,
    ProviderResult,
    ResendEmailProvider,
)
from tests.test_matching_api import login, register_and_login
from tests.test_trips import setup_trip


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
    full_name: str = "SOS Email User",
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
    latitude: float = 12.9716,
    longitude: float = 77.5946,
    accuracy: float | None = 12.5,
    message: str = "Need urgent help near the station",
):
    payload: dict[str, object] = {
        "latitude": latitude,
        "longitude": longitude,
        "message": message,
    }
    if accuracy is not None:
        payload["accuracy"] = accuracy
    return client.post("/api/v1/emergency-alerts", json=payload, headers=csrf_headers)


def _enable_live_resend(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "SOS_DELIVERY_MODE", "live")
    monkeypatch.setattr(settings, "SOS_EMAIL_PROVIDER", "resend")
    monkeypatch.setattr(settings, "SOS_EMAIL_ENABLED", True)
    monkeypatch.setattr(settings, "SOS_SMS_ENABLED", False)
    monkeypatch.setattr(settings, "RESEND_API_KEY", "re_test_key_not_real")
    monkeypatch.setattr(settings, "RESEND_FROM_EMAIL", "safety@test.example")


def test_live_resend_emails_every_trusted_contact_with_valid_email(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _enable_live_resend(monkeypatch)
    sent: list[DeliveryTarget] = []

    def fake_send(self: ResendEmailProvider, target: DeliveryTarget) -> ProviderResult:
        sent.append(target)
        return ProviderResult(
            accepted=True,
            provider_message_id=f"resend-{len(sent)}",
            status=DeliveryStatus.ACCEPTED,
        )

    monkeypatch.setattr(ResendEmailProvider, "send", fake_send)
    _register(
        client,
        csrf_headers,
        email="sos.live.multi@example.com",
        username="sos.live.multi",
        full_name="Asha Live User",
    )
    _contact(
        client,
        csrf_headers,
        name="Meera Contact",
        phone="+919876543401",
        email="meera.contact@example.com",
    )
    _contact(
        client,
        csrf_headers,
        name="Ravi Contact",
        phone="+919876543402",
        email="ravi.contact@example.com",
    )

    created = _sos(
        client,
        csrf_headers,
        latitude=12.9716123456,
        longitude=77.6412987654,
        accuracy=18.126789,
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["delivery_mode"] == "live"
    assert body["external_delivery"] == "accepted"
    assert len(body["deliveries"]) == 2
    assert all(item["channel"] == "email" for item in body["deliveries"])
    assert all(item["provider"] == "resend" for item in body["deliveries"])
    assert all(item["status"] == "accepted" for item in body["deliveries"])
    assert all(item["attempt_count"] == 1 for item in body["deliveries"])
    assert all("provider_message_id" not in item for item in body["deliveries"])

    assert {target.recipient for target in sent} == {
        "meera.contact@example.com",
        "ravi.contact@example.com",
    }
    for target in sent:
        assert target.owner_name == "Asha Live User"
        assert target.emergency_message == "Need urgent help near the station"
        assert target.latitude == "12.971612"
        assert target.longitude == "77.641299"
        assert target.maps_url == (
            "https://www.google.com/maps/search/?api=1&query=12.971612,77.641299"
        )
        assert target.triggered_at is not None
        assert target.link.startswith("http://localhost:5173/emergency/")

    alert_id = uuid.UUID(body["alert"]["id"])
    stored = list(
        db_session.scalars(
            select(EmergencyAlertDelivery).where(
                EmergencyAlertDelivery.emergency_alert_id == alert_id
            )
        ).all()
    )
    assert len(stored) == 2
    assert all(item.status == DeliveryStatus.ACCEPTED for item in stored)
    assert all(item.provider_message_id is not None for item in stored)


def test_resend_request_contains_emergency_details_without_real_network(
    client: TestClient,
    csrf_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _enable_live_resend(monkeypatch)
    captured: list[object] = []

    def fake_urlopen(request: object, timeout: float) -> _FakeResponse:
        captured.append(request)
        return _FakeResponse({"id": "email_provider_123"})

    monkeypatch.setattr(delivery_providers, "urlopen", fake_urlopen)
    _register(
        client,
        csrf_headers,
        email="sos.live.payload@example.com",
        username="sos.live.payload",
        full_name="Kavya Payload User",
    )
    _contact(
        client,
        csrf_headers,
        name="Nisha Contact",
        phone="+919876543403",
        email="nisha.contact@example.com",
    )

    created = _sos(
        client,
        csrf_headers,
        latitude=12.9716123456,
        longitude=77.6412987654,
        message="Please call me",
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["external_delivery"] == "accepted"
    assert body["deliveries"][0]["status"] == "accepted"
    assert len(captured) == 1

    request = captured[0]
    assert request.full_url == "https://api.resend.com/emails"  # type: ignore[attr-defined]
    assert request.get_header("Authorization") == "Bearer re_test_key_not_real"  # type: ignore[attr-defined]
    payload = json.loads(request.data.decode("utf-8"))  # type: ignore[attr-defined]
    assert payload["from"] == "safety@test.example"
    assert payload["to"] == ["nisha.contact@example.com"]
    assert "Kavya Payload User" in payload["subject"]
    text = payload["text"]
    assert "Kavya Payload User" in text
    assert "Please call me" in text
    assert "12.971612, 77.641299" in text
    assert "https://www.google.com/maps/search/?api=1&query=12.971612,77.641299" in text
    assert re.search(r"Alert time: \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} UTC", text)
    assert "https://www.google.com/maps" in payload["html"]

    alert = client.get(f"/api/v1/emergency-alerts/{body['alert']['id']}").json()
    assert "provider_message_id" not in alert["deliveries"][0]


def test_missing_trusted_contact_emails_are_handled_gracefully(
    client: TestClient,
    csrf_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _enable_live_resend(monkeypatch)
    sent: list[str] = []

    def fake_send(self: ResendEmailProvider, target: DeliveryTarget) -> ProviderResult:
        sent.append(target.recipient)
        return ProviderResult(accepted=True, provider_message_id="resend-one")

    monkeypatch.setattr(ResendEmailProvider, "send", fake_send)
    _register(
        client,
        csrf_headers,
        email="sos.live.missing@example.com",
        username="sos.live.missing",
    )
    _contact(
        client,
        csrf_headers,
        name="No Email Contact",
        phone="+919876543404",
        email=None,
    )
    _contact(
        client,
        csrf_headers,
        name="Valid Email Contact",
        phone="+919876543405",
        email="valid.contact@example.com",
    )

    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["external_delivery"] == "accepted"
    assert len(body["deliveries"]) == 1
    assert sent == ["valid.contact@example.com"]

    _register(
        client,
        csrf_headers,
        email="sos.live.noemails@example.com",
        username="sos.live.noemails",
    )
    _contact(
        client,
        csrf_headers,
        name="Also No Email",
        phone="+919876543406",
        email=None,
    )
    no_emails = _sos(client, csrf_headers)
    assert no_emails.status_code == 201, no_emails.text
    assert no_emails.json()["external_delivery"] == "unavailable"
    assert no_emails.json()["deliveries"] == []


def test_invalid_email_is_recorded_as_failed_without_network_call(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _enable_live_resend(monkeypatch)

    def unexpected_urlopen(*args: object, **kwargs: object) -> object:
        raise AssertionError("Network must not be called for an invalid email")

    monkeypatch.setattr(delivery_providers, "urlopen", unexpected_urlopen)
    _register(
        client,
        csrf_headers,
        email="sos.live.invalid@example.com",
        username="sos.live.invalid",
    )
    contact_id = _contact(
        client,
        csrf_headers,
        name="Broken Email Contact",
        phone="+919876543407",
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
    assert len(body["deliveries"]) == 1
    delivery = body["deliveries"][0]
    assert delivery["status"] == "failed"
    assert delivery["failure_code"] == "invalid_recipient"
    assert delivery["failure_reason"]
    assert client.get("/api/v1/emergency-alerts/me").json()[0]["id"] == body["alert"]["id"]


def test_provider_failure_is_recorded_and_alert_is_preserved(
    client: TestClient,
    csrf_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _enable_live_resend(monkeypatch)

    def reject_request(request: object, timeout: float) -> object:
        raise HTTPError(
            "https://api.resend.com/emails",
            422,
            "Unprocessable Entity",
            {},
            io.BytesIO(b'{"message":"Sender address is not verified"}'),
        )

    monkeypatch.setattr(delivery_providers, "urlopen", reject_request)
    _register(
        client,
        csrf_headers,
        email="sos.live.failure@example.com",
        username="sos.live.failure",
    )
    _contact(
        client,
        csrf_headers,
        name="Provider Failure Contact",
        phone="+919876543408",
        email="failure.contact@example.com",
    )

    created = _sos(client, csrf_headers)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["external_delivery"] == "failed"
    delivery = body["deliveries"][0]
    assert delivery["status"] == "failed"
    assert delivery["failure_code"] == "provider_rejected"
    assert "Sender address is not verified" in delivery["failure_reason"]
    assert client.get("/api/v1/emergency-alerts/active").json()["alert"]["id"] == body["alert"]["id"]
    assert client.get("/api/v1/emergency-alerts/me").json()[0]["id"] == body["alert"]["id"]


def test_disabled_and_live_configuration_and_no_mock_fallback(
    client: TestClient,
    csrf_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "SOS_DELIVERY_MODE", "disabled")
    monkeypatch.setattr(settings, "SOS_EMAIL_ENABLED", False)
    monkeypatch.setattr(settings, "RESEND_API_KEY", None)
    monkeypatch.setattr(settings, "RESEND_FROM_EMAIL", None)
    _register(
        client,
        csrf_headers,
        email="sos.config.disabled@example.com",
        username="sos.config.disabled",
    )
    config = client.get("/api/v1/emergency-alerts/config")
    assert config.status_code == 200, config.text
    assert config.json()["delivery_mode"] == "disabled"
    assert config.json()["email_delivery_ready"] is False

    _contact(
        client,
        csrf_headers,
        name="Disabled Contact",
        phone="+919876543409",
        email="disabled.contact@example.com",
    )
    disabled = _sos(client, csrf_headers)
    assert disabled.status_code == 201, disabled.text
    assert disabled.json()["external_delivery"] == "none"
    assert disabled.json()["deliveries"] == []

    _enable_live_resend(monkeypatch)
    live_config = client.get("/api/v1/emergency-alerts/config").json()
    assert live_config["delivery_mode"] == "live"
    assert live_config["email_enabled"] is True
    assert live_config["email_credentials_configured"] is True
    assert live_config["email_delivery_ready"] is True

    monkeypatch.setattr(settings, "SOS_EMAIL_PROVIDER", "mock")
    mock_config = client.get("/api/v1/emergency-alerts/config").json()
    assert mock_config["email_delivery_ready"] is False
    _register(
        client,
        csrf_headers,
        email="sos.config.nomock@example.com",
        username="sos.config.nomock",
    )
    _contact(
        client,
        csrf_headers,
        name="No Mock Contact",
        phone="+919876543410",
        email="nomock.contact@example.com",
    )

    def forbidden_send(self: ResendEmailProvider, target: DeliveryTarget) -> ProviderResult:
        raise AssertionError("Mock provider must not be used silently in live mode")

    monkeypatch.setattr(ResendEmailProvider, "send", forbidden_send)
    live = _sos(client, csrf_headers)
    assert live.status_code == 201, live.text
    assert live.json()["external_delivery"] == "failed"
    assert live.json()["deliveries"][0]["status"] == "failed"
    assert live.json()["deliveries"][0]["failure_code"] == "missing_credentials"


def test_sos_and_trip_location_gps_coordinates_are_normalized(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    _register(
        client,
        csrf_headers,
        email="sos.gps.normalize@example.com",
        username="sos.gps.normalize",
    )
    created = _sos(
        client,
        csrf_headers,
        latitude=12.9716123456,
        longitude=77.6412987654,
        accuracy=18.126789,
    )
    assert created.status_code == 201, created.text
    alert = created.json()["alert"]
    assert alert["latitude"] == "12.971612"
    assert alert["longitude"] == "77.641299"
    assert alert["location_accuracy"] == "18.13"
    assert created.json()["location_available"] is True

    out_of_range = _sos(
        client,
        csrf_headers,
        latitude=90.0000049,
        longitude=77.6412987654,
    )
    assert out_of_range.status_code == 422

    ride = setup_trip(client, csrf_headers)
    login(client, csrf_headers, "driver@example.com")
    started = client.post(f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers)
    assert started.status_code == 200, started.text
    shared = client.post(
        f"/api/v1/trips/{ride['id']}/locations",
        json={
            "latitude": 12.9716123456,
            "longitude": 77.6412987654,
            "accuracy": 18.126789,
        },
        headers=csrf_headers,
    )
    assert shared.status_code == 201, shared.text
    assert shared.json()["latitude"] == "12.971612"
    assert shared.json()["longitude"] == "77.641299"
    assert shared.json()["accuracy"] == "18.13"

    invalid = client.post(
        f"/api/v1/trips/{ride['id']}/locations",
        json={"latitude": -90.0000049, "longitude": 77.6412},
        headers=csrf_headers,
    )
    assert invalid.status_code == 422
