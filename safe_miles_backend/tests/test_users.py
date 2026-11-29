from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.user import User
from tests.conftest import build_registration

SENSITIVE_KEYS = {"password", "password_hash", "hashed_password"}


def login(client: TestClient, csrf_headers: dict[str, str]) -> None:
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "aarohi@example.com", "password": "StrongPass1!"},
        headers=csrf_headers,
    )
    assert response.status_code == 200


def test_unauthenticated_profile_access_rejected(client: TestClient) -> None:
    response = client.get("/api/v1/users/me")
    assert response.status_code == 401


def test_invalid_token_profile_access_rejected(client: TestClient) -> None:
    response = client.get(
        "/api/v1/users/me",
        headers={"Authorization": "Bearer invalid.token.value"},
    )
    assert response.status_code == 401


def test_authenticated_profile_retrieval(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers)

    response = client.get("/api/v1/users/me")

    assert response.status_code == 200
    body = response.json()
    assert body["full_name"] == "Aarohi Sharma"
    assert body["username"] == "aarohi.sharma"
    assert body["email"] == "aarohi@example.com"
    assert body["role"] == "passenger"
    assert SENSITIVE_KEYS.isdisjoint(body.keys())


def test_successful_profile_update(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
    db_session: Session,
) -> None:
    login(client, csrf_headers)

    response = client.put(
        "/api/v1/users/me",
        json={"full_name": "Aarohi S. Verma", "username": "aarohi.verma"},
        headers=csrf_headers,
    )

    assert response.status_code == 200
    body = response.json()
    assert body["full_name"] == "Aarohi S. Verma"
    assert body["username"] == "aarohi.verma"
    assert body["email"] == "aarohi@example.com"

    stored = (
        db_session.query(User)
        .filter(User.email == "aarohi@example.com")
        .one()
    )
    assert stored.full_name == "Aarohi S. Verma"
    assert stored.username == "aarohi.verma"

    refreshed = client.get("/api/v1/users/me")
    assert refreshed.json()["username"] == "aarohi.verma"


def test_profile_update_rejects_taken_username(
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
    response = client.put(
        "/api/v1/users/me",
        json={"username": "meera.nair"},
        headers=csrf_headers,
    )

    assert response.status_code == 409
    assert "username" in response.json()["detail"].lower()


def test_profile_update_requires_csrf(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers)

    response = client.put(
        "/api/v1/users/me",
        json={"full_name": "Aarohi S. Verma"},
    )

    assert response.status_code == 403


def test_profile_update_requires_authentication(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    response = client.put(
        "/api/v1/users/me",
        json={"full_name": "Aarohi S. Verma"},
        headers=csrf_headers,
    )

    assert response.status_code == 401


def test_password_hashes_never_returned(
    client: TestClient,
    csrf_headers: dict[str, str],
    registration_payload: dict[str, object],
) -> None:
    register = client.post(
        "/api/v1/auth/register",
        json=registration_payload,
        headers=csrf_headers,
    )
    login_response = client.post(
        "/api/v1/auth/login",
        json={"email": "aarohi@example.com", "password": "StrongPass1!"},
        headers=csrf_headers,
    )
    profile = client.get("/api/v1/users/me")

    for response in (register, login_response, profile):
        assert response.status_code in (200, 201)
        assert SENSITIVE_KEYS.isdisjoint(response.json().keys())
        assert "$argon2" not in response.text
