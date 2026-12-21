from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database.connection import engine, get_db
from app.main import app


@pytest.fixture(autouse=True)
def safe_sos_delivery_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    """Keep every test on safe defaults regardless of local .env values."""
    monkeypatch.setattr(settings, "SOS_DELIVERY_MODE", "disabled")
    monkeypatch.setattr(settings, "SOS_EMAIL_PROVIDER", "resend")
    monkeypatch.setattr(settings, "SOS_SMS_PROVIDER", "msg91")
    monkeypatch.setattr(settings, "SOS_EMAIL_ENABLED", False)
    monkeypatch.setattr(settings, "SOS_SMS_ENABLED", False)
    monkeypatch.setattr(settings, "SOS_DELIVERY_RETRY_ENABLED", False)
    monkeypatch.setattr(settings, "RESEND_API_KEY", None)
    monkeypatch.setattr(settings, "RESEND_FROM_EMAIL", None)
    monkeypatch.setattr(settings, "RESEND_WEBHOOK_SECRET", None)
    monkeypatch.setattr(settings, "SENDLIBERTY_API_KEY", None)
    monkeypatch.setattr(settings, "SENDLIBERTY_FROM_EMAIL", None)
    monkeypatch.setattr(settings, "MSG91_AUTH_KEY", None)
    monkeypatch.setattr(settings, "MSG91_SENDER_ID", None)
    monkeypatch.setattr(settings, "MSG91_TEMPLATE_ID", None)
    monkeypatch.setattr(settings, "SOS_DELIVERY_MAX_ATTEMPTS", 3)


@pytest.fixture()
def db_session() -> Generator[Session]:
    """Provide a session whose writes are always rolled back after the test.

    A savepoint keeps application commits contained while the outer
    transaction is rolled back, so the development database is never modified.
    """
    connection = engine.connect()
    outer_transaction = connection.begin()
    session = Session(
        bind=connection,
        join_transaction_mode="create_savepoint",
        autoflush=False,
        expire_on_commit=False,
    )

    try:
        yield session
    finally:
        session.close()
        outer_transaction.rollback()
        connection.close()


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient]:
    def override_get_db() -> Generator[Session]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def csrf_headers(client: TestClient) -> dict[str, str]:
    response = client.get("/api/v1/auth/csrf")
    assert response.status_code == 200
    return {"X-CSRF-Token": response.json()["csrf_token"]}


def build_registration(**overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {
        "full_name": "Aarohi Sharma",
        "username": "aarohi.sharma",
        "email": "aarohi@example.com",
        "password": "StrongPass1!",
        "confirm_password": "StrongPass1!",
        "accept_terms": True,
    }
    payload.update(overrides)
    return payload


@pytest.fixture()
def registration_payload() -> dict[str, object]:
    return build_registration()


@pytest.fixture()
def registered_user(
    client: TestClient,
    csrf_headers: dict[str, str],
    registration_payload: dict[str, object],
) -> dict[str, object]:
    response = client.post(
        "/api/v1/auth/register",
        json=registration_payload,
        headers=csrf_headers,
    )
    assert response.status_code == 201
    return response.json()
