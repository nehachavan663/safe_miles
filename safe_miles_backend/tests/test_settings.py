from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.notification import Notification
from app.models.user import User
from app.models.user_preference import UserPreference
from app.services.notification_service import notify
from tests.conftest import build_registration
from tests.test_matching_api import login, register_and_login
from tests.test_trips import setup_trip

PASSWORD = "StrongPass1!"
NEW_PASSWORD = "EvenStronger2@"


def _register(client: TestClient, csrf_headers: dict[str, str]) -> dict[str, object]:
    return register_and_login(
        client,
        csrf_headers,
        email="settings.owner@example.com",
        username="settings.owner",
        full_name="Settings Owner",
    )


def test_preferences_require_authentication(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    assert client.get("/api/v1/settings/preferences").status_code == 401
    assert (
        client.put(
            "/api/v1/settings/preferences",
            json={"booking_notifications": False},
            headers=csrf_headers,
        ).status_code
        == 401
    )


def test_preferences_default_to_enabled_and_require_csrf(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    _register(client, csrf_headers)

    response = client.get("/api/v1/settings/preferences")
    assert response.status_code == 200
    assert response.json() == {
        "booking_notifications": True,
        "ride_notifications": True,
        "trip_notifications": True,
        "allow_trip_location_sharing": True,
    }

    missing_csrf = client.put(
        "/api/v1/settings/preferences",
        json={"booking_notifications": False},
    )
    assert missing_csrf.status_code == 403


def test_preferences_update_persists(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    _register(client, csrf_headers)

    response = client.put(
        "/api/v1/settings/preferences",
        json={
            "booking_notifications": False,
            "allow_trip_location_sharing": False,
        },
        headers=csrf_headers,
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["booking_notifications"] is False
    assert body["ride_notifications"] is True
    assert body["trip_notifications"] is True
    assert body["allow_trip_location_sharing"] is False

    stored = db_session.scalar(select(UserPreference))
    assert stored is not None
    assert stored.booking_notifications is False
    assert stored.ride_notifications is True
    assert stored.allow_trip_location_sharing is False

    reloaded = client.get("/api/v1/settings/preferences")
    assert reloaded.json() == body

    rejected = client.put(
        "/api/v1/settings/preferences",
        json={"unknown_setting": False},
        headers=csrf_headers,
    )
    assert rejected.status_code == 422


def test_notification_preferences_are_enforced(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    _register(client, csrf_headers)
    update = client.put(
        "/api/v1/settings/preferences",
        json={
            "booking_notifications": False,
            "ride_notifications": False,
            "trip_notifications": False,
        },
        headers=csrf_headers,
    )
    assert update.status_code == 200, update.text

    user = db_session.scalar(select(User).where(User.email == "settings.owner@example.com"))
    assert user is not None

    assert notify(db_session, user.id, "join_request_received", "Request", "Body") is None
    assert notify(db_session, user.id, "booking_cancelled", "Booking", "Body") is None
    assert notify(db_session, user.id, "ride_cancelled", "Ride", "Body") is None
    assert notify(db_session, user.id, "trip_started", "Trip", "Body") is None
    assert notify(db_session, user.id, "emergency_alert", "SOS", "Body") is not None
    assert notify(db_session, user.id, "admin_emergency_alert", "SOS", "Body") is not None
    db_session.commit()

    count = db_session.scalar(
        select(func.count())
        .select_from(Notification)
        .where(Notification.user_id == user.id)
    )
    assert count == 2


def test_trip_location_sharing_preference_is_enforced(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    ride = setup_trip(client, csrf_headers)
    login(client, csrf_headers, "driver@example.com")
    started = client.post(f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers)
    assert started.status_code == 200, started.text

    shared = client.post(
        f"/api/v1/trips/{ride['id']}/locations",
        json={"latitude": 12.972, "longitude": 77.641},
        headers=csrf_headers,
    )
    assert shared.status_code == 201, shared.text
    driver_id = shared.json()["user_id"]

    login(client, csrf_headers, "passenger@example.com")
    visible = client.get(f"/api/v1/trips/{ride['id']}/locations/latest")
    assert visible.status_code == 200, visible.text
    assert driver_id in {item["user_id"] for item in visible.json()["locations"]}

    login(client, csrf_headers, "driver@example.com")
    disabled = client.put(
        "/api/v1/settings/preferences",
        json={"allow_trip_location_sharing": False},
        headers=csrf_headers,
    )
    assert disabled.status_code == 200, disabled.text

    blocked = client.post(
        f"/api/v1/trips/{ride['id']}/locations",
        json={"latitude": 12.973, "longitude": 77.642},
        headers=csrf_headers,
    )
    assert blocked.status_code == 409
    assert "turned off" in blocked.json()["detail"].lower()

    login(client, csrf_headers, "passenger@example.com")
    hidden = client.get(f"/api/v1/trips/{ride['id']}/locations/latest")
    assert hidden.status_code == 200, hidden.text
    assert driver_id not in {item["user_id"] for item in hidden.json()["locations"]}

    history = client.get(f"/api/v1/trips/{ride['id']}/locations")
    assert history.status_code == 200, history.text
    assert driver_id not in {item["user_id"] for item in history.json()}


def test_email_change_requires_password_and_unique_email(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    _register(client, csrf_headers)

    wrong_password = client.put(
        "/api/v1/users/me/email",
        json={"new_email": "new.owner@example.com", "current_password": "WrongPass1!"},
        headers=csrf_headers,
    )
    assert wrong_password.status_code == 400
    assert wrong_password.json()["detail"] == "Current password is incorrect."

    changed = client.put(
        "/api/v1/users/me/email",
        json={"new_email": "New.Owner@Example.com", "current_password": PASSWORD},
        headers=csrf_headers,
    )
    assert changed.status_code == 200, changed.text
    assert changed.json()["email"] == "new.owner@example.com"

    login_response = client.post(
        "/api/v1/auth/login",
        json={"email": "new.owner@example.com", "password": PASSWORD},
        headers=csrf_headers,
    )
    assert login_response.status_code == 200

    second = client.post(
        "/api/v1/auth/register",
        json=build_registration(
            email="taken@example.com",
            username="taken.user",
            full_name="Taken User",
        ),
        headers=csrf_headers,
    )
    assert second.status_code == 201

    duplicate = client.put(
        "/api/v1/users/me/email",
        json={"new_email": "taken@example.com", "current_password": PASSWORD},
        headers=csrf_headers,
    )
    assert duplicate.status_code == 409
    assert "already exists" in duplicate.json()["detail"].lower()


def test_password_change_replaces_credentials(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    _register(client, csrf_headers)

    wrong_current = client.put(
        "/api/v1/users/me/password",
        json={
            "current_password": "WrongPass1!",
            "new_password": NEW_PASSWORD,
            "confirm_password": NEW_PASSWORD,
        },
        headers=csrf_headers,
    )
    assert wrong_current.status_code == 400
    assert wrong_current.json()["detail"] == "Current password is incorrect."

    weak = client.put(
        "/api/v1/users/me/password",
        json={
            "current_password": PASSWORD,
            "new_password": "weakpass",
            "confirm_password": "weakpass",
        },
        headers=csrf_headers,
    )
    assert weak.status_code == 422

    changed = client.put(
        "/api/v1/users/me/password",
        json={
            "current_password": PASSWORD,
            "new_password": NEW_PASSWORD,
            "confirm_password": NEW_PASSWORD,
        },
        headers=csrf_headers,
    )
    assert changed.status_code == 200, changed.text
    assert changed.json()["message"] == "Your password has been changed."

    old_login = client.post(
        "/api/v1/auth/login",
        json={"email": "settings.owner@example.com", "password": PASSWORD},
        headers=csrf_headers,
    )
    assert old_login.status_code == 401

    new_login = client.post(
        "/api/v1/auth/login",
        json={"email": "settings.owner@example.com", "password": NEW_PASSWORD},
        headers=csrf_headers,
    )
    assert new_login.status_code == 200

    same_password = client.put(
        "/api/v1/users/me/password",
        json={
            "current_password": NEW_PASSWORD,
            "new_password": NEW_PASSWORD,
            "confirm_password": NEW_PASSWORD,
        },
        headers=csrf_headers,
    )
    assert same_password.status_code == 400
    assert "different" in same_password.json()["detail"].lower()
