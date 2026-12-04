import uuid
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_access_token, verify_password
from app.models.user import User
from tests.conftest import build_registration


def test_successful_registration(
    client: TestClient,
    csrf_headers: dict[str, str],
    registration_payload: dict[str, object],
    db_session: Session,
) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json=registration_payload,
        headers=csrf_headers,
    )

    assert response.status_code == 201
    body = response.json()
    assert body["email"] == "aarohi@example.com"
    assert body["username"] == "aarohi.sharma"
    assert body["gender"] == "woman"
    assert body["role"] == "passenger"
    assert body["is_active"] is True
    assert body["created_at"]
    assert "password" not in body
    assert "password_hash" not in body

    stored = db_session.query(User).filter(User.email == "aarohi@example.com").one()
    assert stored.gender == "woman"
    assert stored.password_hash != registration_payload["password"]
    assert stored.password_hash.startswith("$argon2")
    assert verify_password(str(registration_payload["password"]), stored.password_hash)


def test_duplicate_email_rejected(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json=build_registration(username="another.user"),
        headers=csrf_headers,
    )

    assert response.status_code == 409
    assert "email" in response.json()["detail"].lower()


def test_duplicate_username_rejected(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json=build_registration(email="another@example.com"),
        headers=csrf_headers,
    )

    assert response.status_code == 409
    assert "username" in response.json()["detail"].lower()


def test_invalid_email_rejected(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json=build_registration(email="not-an-email"),
        headers=csrf_headers,
    )

    assert response.status_code == 422


def test_weak_password_rejected(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json=build_registration(password="weakpass", confirm_password="weakpass"),
        headers=csrf_headers,
    )

    assert response.status_code == 422
    assert "password" in str(response.json()).lower()


def test_password_confirmation_must_match(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json=build_registration(confirm_password="Different1!"),
        headers=csrf_headers,
    )

    assert response.status_code == 422
    assert "match" in str(response.json()).lower()


def test_registration_requires_terms(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json=build_registration(accept_terms=False),
        headers=csrf_headers,
    )

    assert response.status_code == 422


def test_registration_without_gender_succeeds(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    payload = build_registration()
    payload.pop("gender")

    response = client.post(
        "/api/v1/auth/register",
        json=payload,
        headers=csrf_headers,
    )

    assert response.status_code == 201, response.text
    assert response.json()["gender"] is None


@pytest.mark.parametrize(
    "gender",
    ["woman", "man", "non_binary", "prefer_not_to_say"],
)
def test_registration_accepts_every_supported_gender(
    client: TestClient,
    csrf_headers: dict[str, str],
    gender: str,
) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json=build_registration(
            email=f"{gender}@example.com",
            username=f"{gender}.user",
            gender=gender,
        ),
        headers=csrf_headers,
    )

    assert response.status_code == 201, response.text
    assert response.json()["gender"] == gender


def test_registration_requires_csrf_token(
    client: TestClient,
    registration_payload: dict[str, object],
) -> None:
    client.get("/api/v1/auth/csrf")
    response = client.post(
        "/api/v1/auth/register",
        json=registration_payload,
    )

    assert response.status_code == 403


def test_successful_login_sets_httponly_cookie(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "aarohi@example.com", "password": "StrongPass1!"},
        headers=csrf_headers,
    )

    assert response.status_code == 200
    assert response.json()["email"] == "aarohi@example.com"

    set_cookie = response.headers.get("set-cookie", "").lower()
    assert settings.AUTH_COOKIE_NAME.lower() in set_cookie
    assert "httponly" in set_cookie

    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["username"] == "aarohi.sharma"


def test_incorrect_password_rejected(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "aarohi@example.com", "password": "WrongPass1!"},
        headers=csrf_headers,
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid email or password."


def test_unknown_email_rejected(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "StrongPass1!"},
        headers=csrf_headers,
    )

    assert response.status_code == 401


def test_invalid_jwt_rejected(client: TestClient) -> None:
    client.cookies.set(settings.AUTH_COOKIE_NAME, "this-is-not-a-jwt")
    response = client.get("/api/v1/auth/me")

    assert response.status_code == 401


def test_expired_jwt_rejected(client: TestClient) -> None:
    token = create_access_token(
        subject=str(uuid.uuid4()),
        expires_delta=timedelta(seconds=-5),
    )
    client.cookies.set(settings.AUTH_COOKIE_NAME, token)
    response = client.get("/api/v1/auth/me")

    assert response.status_code == 401


def test_logout_clears_session(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "aarohi@example.com", "password": "StrongPass1!"},
        headers=csrf_headers,
    )
    assert login.status_code == 200
    assert client.get("/api/v1/auth/me").status_code == 200

    logout = client.post("/api/v1/auth/logout", headers=csrf_headers)

    assert logout.status_code == 200
    assert logout.json()["message"]
    assert client.get("/api/v1/auth/me").status_code == 401
