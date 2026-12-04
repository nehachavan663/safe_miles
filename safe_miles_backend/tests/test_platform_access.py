import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.enums import UserRole
from app.models.user import User
from tests.conftest import build_registration

PASSWORD = "StrongPass1!"


def register_and_login(
    client: TestClient,
    csrf_headers: dict[str, str],
    *,
    email: str,
    username: str,
    gender: object = "woman",
) -> None:
    payload = build_registration(email=email, username=username)
    if gender is None:
        payload.pop("gender")
    else:
        payload["gender"] = gender

    response = client.post(
        "/api/v1/auth/register",
        json=payload,
        headers=csrf_headers,
    )
    assert response.status_code == 201, response.text

    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": PASSWORD},
        headers=csrf_headers,
    )
    assert login.status_code == 200, login.text


@pytest.mark.parametrize(
    "gender",
    ["woman", "man", "non_binary", "prefer_not_to_say", None],
)
def test_every_registered_user_can_access_protected_features(
    client: TestClient,
    csrf_headers: dict[str, str],
    gender: object,
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="member@example.com",
        username="member.one",
        gender=gender,
    )

    for path in (
        "/api/v1/rides/all",
        "/api/v1/trusted-contacts",
        "/api/v1/emergency-alerts/me",
        "/api/v1/safety-reports/me",
    ):
        response = client.get(path)
        assert response.status_code == 200, (path, response.text)


def test_profile_email_and_gender_remain_editable(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="profile.access@example.com",
        username="profile.access",
        gender="woman",
    )

    cleared = client.put(
        "/api/v1/users/me",
        json={"gender": None},
        headers=csrf_headers,
    )
    assert cleared.status_code == 200, cleared.text

    assert client.get("/api/v1/rides").status_code == 200

    restored = client.put(
        "/api/v1/users/me",
        json={"gender": "man"},
        headers=csrf_headers,
    )
    assert restored.status_code == 200, restored.text
    assert restored.json()["gender"] == "man"
    assert client.get("/api/v1/rides").status_code == 200


def test_admin_access_is_preserved(
    client: TestClient, csrf_headers: dict[str, str], db_session: Session
) -> None:
    admin = User(
        email="platform.admin@example.com",
        username="platform.admin",
        full_name="Platform Admin",
        password_hash=hash_password(PASSWORD),
        role=UserRole.ADMIN,
    )
    db_session.add(admin)
    db_session.commit()

    login = client.post(
        "/api/v1/auth/login",
        json={"email": admin.email, "password": PASSWORD},
        headers=csrf_headers,
    )
    assert login.status_code == 200, login.text
    assert login.json()["gender"] is None

    assert client.get("/api/v1/rides/all").status_code == 200
    assert client.get("/api/v1/trusted-contacts").status_code == 200
