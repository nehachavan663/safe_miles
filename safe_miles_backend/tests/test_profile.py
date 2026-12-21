from datetime import date, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.user import User
from tests.conftest import build_registration

PASSWORD = "StrongPass1!"


def login(client: TestClient, csrf_headers: dict[str, str]) -> None:
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "aarohi@example.com", "password": PASSWORD},
        headers=csrf_headers,
    )
    assert response.status_code == 200


def test_registration_returns_extended_profile_fields(
    client: TestClient,
    csrf_headers: dict[str, str],
    registration_payload: dict[str, object],
    registered_user: dict[str, object],
) -> None:
    body = registered_user
    assert body["phone"] is None
    assert body["gender"] is None
    assert body["date_of_birth"] is None
    assert body["role"] == "passenger"


def test_profile_update_persists_extended_fields(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
    db_session: Session,
) -> None:
    login(client, csrf_headers)

    response = client.put(
        "/api/v1/users/me",
        json={
            "phone": "+1 (555) 010-4455",
            "date_of_birth": "1995-04-12",
        },
        headers=csrf_headers,
    )

    assert response.status_code == 200
    body = response.json()
    assert body["phone"] == "+15550104455"
    assert body["gender"] is None
    assert body["date_of_birth"] == "1995-04-12"
    assert body["email"] == "aarohi@example.com"

    stored = db_session.query(User).filter(User.email == "aarohi@example.com").one()
    assert stored.phone == "+15550104455"
    assert stored.gender is None
    assert stored.date_of_birth == date(1995, 4, 12)


def test_profile_update_without_gender_preserves_existing_value(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json=build_registration(gender="woman"),
        headers=csrf_headers,
    )
    assert response.status_code == 201
    login(client, csrf_headers)

    update = client.put(
        "/api/v1/users/me",
        json={"phone": "+15550104455"},
        headers=csrf_headers,
    )
    assert update.status_code == 200
    assert update.json()["phone"] == "+15550104455"

    stored = db_session.query(User).filter(User.email == "aarohi@example.com").one()
    assert stored.gender == "woman"


def test_profile_update_can_clear_optional_fields(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers)
    client.put(
        "/api/v1/users/me",
        json={"phone": "+15550104455"},
        headers=csrf_headers,
    )

    response = client.put(
        "/api/v1/users/me",
        json={"phone": None},
        headers=csrf_headers,
    )

    assert response.status_code == 200
    assert response.json()["phone"] is None
    assert response.json()["gender"] is None


def test_profile_update_rejects_invalid_phone(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers)
    response = client.put(
        "/api/v1/users/me",
        json={"phone": "abc"},
        headers=csrf_headers,
    )
    assert response.status_code == 422


def test_profile_update_rejects_underage_date_of_birth(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers)
    underage = (date.today() - timedelta(days=17 * 365)).isoformat()
    response = client.put(
        "/api/v1/users/me",
        json={"date_of_birth": underage},
        headers=csrf_headers,
    )
    assert response.status_code == 422


def test_profile_update_rejects_duplicate_phone(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    second = client.post(
        "/api/v1/auth/register",
        json=build_registration(
            full_name="Meera Nair",
            username="meera.nair",
            email="meera@example.com",
        ),
        headers=csrf_headers,
    )
    assert second.status_code == 201

    login(client, csrf_headers)
    first_update = client.put(
        "/api/v1/users/me",
        json={"phone": "+15550109999"},
        headers=csrf_headers,
    )
    assert first_update.status_code == 200

    meera_login = client.post(
        "/api/v1/auth/login",
        json={"email": "meera@example.com", "password": PASSWORD},
        headers=csrf_headers,
    )
    assert meera_login.status_code == 200

    conflict = client.put(
        "/api/v1/users/me",
        json={"phone": "+15550109999"},
        headers=csrf_headers,
    )
    assert conflict.status_code == 409
    assert "phone" in conflict.json()["detail"].lower()


def test_profile_update_cannot_set_admin_fields(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers)
    response = client.put(
        "/api/v1/users/me",
        json={"role": "admin"},
        headers=csrf_headers,
    )
    assert response.status_code == 422
