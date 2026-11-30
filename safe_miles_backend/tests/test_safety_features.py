import uuid

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.enums import UserRole
from app.models.user import User
from tests.test_matching_api import login, register_and_login
from tests.test_trips import setup_trip

PASSWORD = "StrongPass1!"


def register_outside_user(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="outsider@example.com",
        username="safety.outsider",
        full_name="Safety Outsider",
        gender="woman",
    )


def test_trusted_contacts_are_owner_scoped(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="owner@example.com",
        username="contact.owner",
        full_name="Contact Owner",
    )

    first = client.post(
        "/api/v1/trusted-contacts",
        json={
            "name": "Asha Sharma",
            "phone": "+91 (98765) 43210",
            "relationship": "sister",
            "is_primary": True,
        },
        headers=csrf_headers,
    )
    assert first.status_code == 201, first.text
    first_id = first.json()["id"]
    assert first.json()["phone"] == "+919876543210"
    assert first.json()["relationship"] == "sister"

    second = client.post(
        "/api/v1/trusted-contacts",
        json={
            "name": "Ravi Sharma",
            "phone": "+91 98765 43211",
            "is_primary": True,
        },
        headers=csrf_headers,
    )
    assert second.status_code == 201, second.text
    second_id = second.json()["id"]

    contacts = client.get("/api/v1/trusted-contacts").json()
    assert {item["id"] for item in contacts} == {first_id, second_id}
    assert [item["id"] for item in contacts if item["is_primary"]] == [second_id]

    updated = client.put(
        f"/api/v1/trusted-contacts/{first_id}",
        json={"relationship": "mother"},
        headers=csrf_headers,
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["relationship"] == "mother"

    register_outside_user(client, csrf_headers)
    assert client.get(f"/api/v1/trusted-contacts/{first_id}").status_code == 404
    assert (
        client.delete(
            f"/api/v1/trusted-contacts/{first_id}", headers=csrf_headers
        ).status_code
        == 404
    )

    login(client, csrf_headers, "owner@example.com")
    assert (
        client.delete(
            f"/api/v1/trusted-contacts/{first_id}", headers=csrf_headers
        ).status_code
        == 204
    )
    assert len(client.get("/api/v1/trusted-contacts").json()) == 1


def test_trip_locations_require_active_trip_and_participation(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    ride = setup_trip(client, csrf_headers)
    register_outside_user(client, csrf_headers)
    location = {"latitude": 12.972, "longitude": 77.641}

    outsider = client.post(
        f"/api/v1/trips/{ride['id']}/locations",
        json=location,
        headers=csrf_headers,
    )
    assert outsider.status_code == 404
    assert client.get(f"/api/v1/trips/{ride['id']}/locations").status_code == 404

    login(client, csrf_headers, "passenger@example.com")
    early = client.post(
        f"/api/v1/trips/{ride['id']}/locations",
        json=location,
        headers=csrf_headers,
    )
    assert early.status_code == 409
    assert "in progress" in early.json()["detail"].lower()

    login(client, csrf_headers, "driver@example.com")
    started = client.post(
        f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers
    )
    assert started.status_code == 200
    shared = client.post(
        f"/api/v1/trips/{ride['id']}/locations",
        json=location,
        headers=csrf_headers,
    )
    assert shared.status_code == 201, shared.text
    assert shared.json()["user_id"] is not None

    login(client, csrf_headers, "passenger@example.com")
    visible = client.get(f"/api/v1/trips/{ride['id']}/locations").json()
    assert len(visible) == 1
    assert visible[0]["ride_id"] == ride["id"]


def test_emergency_alert_is_stored_without_external_delivery_claims(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    ride = setup_trip(client, csrf_headers)
    login(client, csrf_headers, "driver@example.com")
    assert (
        client.post(
            f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers
        ).status_code
        == 200
    )

    login(client, csrf_headers, "passenger@example.com")
    created = client.post(
        "/api/v1/emergency-alerts",
        json={
            "ride_id": ride["id"],
            "latitude": 12.972,
            "longitude": 77.641,
            "message": "Need help at the pickup point",
        },
        headers=csrf_headers,
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["external_delivery"] == "none"
    assert body["in_app_notifications_created"] >= 2
    assert body["alert"]["status"] == "active"

    alerts = client.get("/api/v1/emergency-alerts/me").json()
    assert len(alerts) == 1
    alert_id = alerts[0]["id"]

    resolved = client.post(
        f"/api/v1/emergency-alerts/{alert_id}/resolve",
        json={"status": "resolved"},
        headers=csrf_headers,
    )
    assert resolved.status_code == 200, resolved.text
    assert resolved.json()["status"] == "resolved"
    assert resolved.json()["resolved_at"] is not None

    again = client.post(
        f"/api/v1/emergency-alerts/{alert_id}/resolve",
        json={"status": "false_alarm"},
        headers=csrf_headers,
    )
    assert again.status_code == 409


def test_completed_trip_participants_can_rate_each_other(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    ride = setup_trip(client, csrf_headers)
    login(client, csrf_headers, "driver@example.com")
    client.post(f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers)
    client.post(f"/api/v1/trips/{ride['id']}/complete", headers=csrf_headers)

    booking = client.get("/api/v1/rides/bookings/mine").json()[0]
    passenger_id = booking["passenger"]["id"]
    driver_id = booking["ride"]["driver"]["id"]

    login(client, csrf_headers, "passenger@example.com")
    passenger_rating = client.post(
        "/api/v1/ratings",
        json={
            "ride_id": ride["id"],
            "reviewee_id": driver_id,
            "rating": 5,
            "comment": "Safe and punctual",
        },
        headers=csrf_headers,
    )
    assert passenger_rating.status_code == 201, passenger_rating.text

    duplicate = client.post(
        "/api/v1/ratings",
        json={
            "ride_id": ride["id"],
            "reviewee_id": driver_id,
            "rating": 4,
        },
        headers=csrf_headers,
    )
    assert duplicate.status_code == 409

    login(client, csrf_headers, "driver@example.com")
    driver_rating = client.post(
        "/api/v1/ratings",
        json={"ride_id": ride["id"], "reviewee_id": passenger_id, "rating": 4},
        headers=csrf_headers,
    )
    assert driver_rating.status_code == 201, driver_rating.text
    assert len(client.get("/api/v1/ratings/me/written").json()) == 1
    assert len(client.get("/api/v1/ratings/me/received").json()) == 1

    register_outside_user(client, csrf_headers)
    forbidden = client.post(
        "/api/v1/ratings",
        json={"ride_id": ride["id"], "reviewee_id": passenger_id, "rating": 5},
        headers=csrf_headers,
    )
    assert forbidden.status_code == 409


def create_admin(db_session: Session) -> None:
    admin = User(
        email="admin@example.com",
        username="safety.admin",
        full_name="Safety Admin",
        password_hash=hash_password(PASSWORD),
        role=UserRole.ADMIN,
    )
    db_session.add(admin)
    db_session.commit()


def test_safety_reports_are_reviewable_only_by_admins(
    client: TestClient, csrf_headers: dict[str, str], db_session: Session
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="reporter@example.com",
        username="safety.reporter",
        full_name="Safety Reporter",
    )
    created = client.post(
        "/api/v1/safety-reports",
        json={
            "category": "Unsafe driving",
            "description": "The driver drove well above the speed limit.",
        },
        headers=csrf_headers,
    )
    assert created.status_code == 201, created.text
    report_id = created.json()["id"]
    assert created.json()["status"] == "open"
    assert len(client.get("/api/v1/safety-reports/me").json()) == 1

    create_admin(db_session)
    forbidden = client.post(
        f"/api/v1/admin/safety-reports/{report_id}/review",
        json={"status": "under_review"},
        headers=csrf_headers,
    )
    assert forbidden.status_code == 403

    login(client, csrf_headers, "admin@example.com")
    reports = client.get("/api/v1/admin/safety-reports").json()
    assert [item["id"] for item in reports] == [report_id]
    reviewed = client.post(
        f"/api/v1/admin/safety-reports/{report_id}/review",
        json={"status": "under_review"},
        headers=csrf_headers,
    )
    assert reviewed.status_code == 200, reviewed.text
    assert reviewed.json()["status"] == "under_review"

    missing = client.post(
        f"/api/v1/admin/safety-reports/{uuid.uuid4()}/review",
        json={"status": "resolved"},
        headers=csrf_headers,
    )
    assert missing.status_code == 404


def test_trusted_contact_validation_and_editing(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="contact_edit_user@example.com",
        username="contact.edit",
        full_name="Contact Edit User",
    )

    # Invalid email rejected
    invalid_email = client.post(
        "/api/v1/trusted-contacts",
        json={
            "name": "Priya Singh",
            "phone": "+91 98765 11111",
            "email": "not-an-email",
        },
        headers=csrf_headers,
    )
    assert invalid_email.status_code == 422

    # Invalid phone rejected
    invalid_phone = client.post(
        "/api/v1/trusted-contacts",
        json={
            "name": "Priya Singh",
            "phone": "abc",
        },
        headers=csrf_headers,
    )
    assert invalid_phone.status_code == 422

    # Valid creation with email
    created = client.post(
        "/api/v1/trusted-contacts",
        json={
            "name": "Priya Singh",
            "phone": "+91 98765 11111",
            "email": "priya@example.com",
            "relationship": "Friend",
            "is_primary": True,
        },
        headers=csrf_headers,
    )
    assert created.status_code == 201
    contact_id = created.json()["id"]
    assert created.json()["email"] == "priya@example.com"
    assert created.json()["is_primary"] is True

    # Update contact email and name
    updated = client.put(
        f"/api/v1/trusted-contacts/{contact_id}",
        json={
            "name": "Priya Sharma",
            "email": "priya.new@example.com",
            "phone": "+91 98765 22222",
        },
        headers=csrf_headers,
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Priya Sharma"
    assert updated.json()["email"] == "priya.new@example.com"
    assert updated.json()["phone"] == "+919876522222"


def test_live_gps_location_validation_and_lifecycle(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    ride = setup_trip(client, csrf_headers)
    ride_id = ride["id"]

    # 1. Coordinate validation (422)
    login(client, csrf_headers, "driver@example.com")
    assert (
        client.post(
            f"/api/v1/trips/{ride_id}/start", headers=csrf_headers
        ).status_code
        == 200
    )

    # Invalid latitude
    bad_lat = client.post(
        f"/api/v1/trips/{ride_id}/locations",
        json={"latitude": 95.0, "longitude": 77.0},
        headers=csrf_headers,
    )
    assert bad_lat.status_code == 422

    # Invalid longitude
    bad_lng = client.post(
        f"/api/v1/trips/{ride_id}/locations",
        json={"latitude": 12.0, "longitude": 185.0},
        headers=csrf_headers,
    )
    assert bad_lng.status_code == 422

    # Missing coordinate
    missing_coord = client.post(
        f"/api/v1/trips/{ride_id}/locations",
        json={"latitude": 12.0},
        headers=csrf_headers,
    )
    assert missing_coord.status_code == 422

    # 2. Valid location with accuracy accepted
    valid_loc = client.post(
        f"/api/v1/trips/{ride_id}/locations",
        json={"latitude": 12.9716, "longitude": 77.5946, "accuracy": 15.5},
        headers=csrf_headers,
    )
    assert valid_loc.status_code == 201

    # 3. Latest locations endpoint
    latest_resp = client.get(f"/api/v1/trips/{ride_id}/locations/latest")
    assert latest_resp.status_code == 200
    latest_data = latest_resp.json()
    assert len(latest_data["locations"]) == 1
    assert latest_data["locations"][0]["latitude"] == "12.971600"
    # Passenger has not shared a location yet, so passenger id is in pending_user_ids
    assert len(latest_data["pending_user_ids"]) == 1

    # Passenger shares location
    login(client, csrf_headers, "passenger@example.com")
    p_loc = client.post(
        f"/api/v1/trips/{ride_id}/locations",
        json={"latitude": 12.9352, "longitude": 77.6245},
        headers=csrf_headers,
    )
    assert p_loc.status_code == 201

    latest_resp2 = client.get(f"/api/v1/trips/{ride_id}/locations/latest")
    assert latest_resp2.status_code == 200
    assert len(latest_resp2.json()["locations"]) == 2
    assert len(latest_resp2.json()["pending_user_ids"]) == 0

    # 4. Outsider cannot access latest locations (404)
    register_outside_user(client, csrf_headers)
    assert (
        client.get(f"/api/v1/trips/{ride_id}/locations/latest").status_code
        == 404
    )

    # 5. After trip completion, location updates are rejected (409)
    login(client, csrf_headers, "driver@example.com")
    assert (
        client.post(
            f"/api/v1/trips/{ride_id}/complete", headers=csrf_headers
        ).status_code
        == 200
    )

    post_complete = client.post(
        f"/api/v1/trips/{ride_id}/locations",
        json={"latitude": 12.9716, "longitude": 77.5946},
        headers=csrf_headers,
    )
    assert post_complete.status_code == 409
