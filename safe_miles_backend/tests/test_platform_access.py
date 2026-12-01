from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.dependencies import WOMEN_ONLY_PLATFORM_MESSAGE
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
) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json=build_registration(email=email, username=username),
        headers=csrf_headers,
    )
    assert response.status_code == 201, response.text

    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": PASSWORD},
        headers=csrf_headers,
    )
    assert login.status_code == 200, login.text


def test_eligible_woman_can_access_protected_features(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="eligible@example.com",
        username="eligible.user",
    )

    assert client.get("/api/v1/rides/all").status_code == 200
    assert client.get("/api/v1/trusted-contacts").status_code == 200
    assert client.get("/api/v1/emergency-alerts/me").status_code == 200


def test_ineligible_existing_user_is_blocked_from_protected_features(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="ineligible@example.com",
        username="ineligible.user",
    )

    profile_update = client.put(
        "/api/v1/users/me",
        json={"gender": "man"},
        headers=csrf_headers,
    )
    assert profile_update.status_code == 200, profile_update.text

    protected_paths = [
        "/api/v1/rides/all",
        "/api/v1/trusted-contacts",
        "/api/v1/emergency-alerts/me",
        "/api/v1/safety-reports/me",
    ]
    for path in protected_paths:
        response = client.get(path)
        assert response.status_code == 403, path
        assert response.json()["detail"] == WOMEN_ONLY_PLATFORM_MESSAGE

    sos = client.post(
        "/api/v1/emergency-alerts",
        json={},
        headers=csrf_headers,
    )
    assert sos.status_code == 403
    assert sos.json()["detail"] == WOMEN_ONLY_PLATFORM_MESSAGE

    assert client.get("/api/v1/users/me").status_code == 200


def test_missing_gender_is_blocked_but_profile_stays_editable(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="missing.gender@example.com",
        username="missing.gender",
    )

    cleared = client.put(
        "/api/v1/users/me",
        json={"gender": None},
        headers=csrf_headers,
    )
    assert cleared.status_code == 200, cleared.text

    rides = client.get("/api/v1/rides")
    assert rides.status_code == 403
    assert rides.json()["detail"] == WOMEN_ONLY_PLATFORM_MESSAGE

    profile = client.get("/api/v1/users/me")
    assert profile.status_code == 200
    assert profile.json()["gender"] is None

    restored = client.put(
        "/api/v1/users/me",
        json={"gender": "woman"},
        headers=csrf_headers,
    )
    assert restored.status_code == 200
    assert client.get("/api/v1/rides").status_code == 200


def test_admin_access_is_not_blocked_by_women_only_guard(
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
