import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.booking import Booking
from app.models.enums import BookingStatus, RideRequestStatus, RideStatus
from app.models.ride import Ride
from app.models.ride_request import RideRequest
from tests.test_rides import login, register, ride_payload


def cancelled_ride(client: TestClient, csrf_headers: dict[str, str]) -> str:
    created = client.post(
        "/api/v1/rides", json=ride_payload(), headers=csrf_headers
    )
    assert created.status_code == 201
    ride_id = created.json()["id"]
    cancelled = client.post(
        f"/api/v1/rides/{ride_id}/cancel", headers=csrf_headers
    )
    assert cancelled.status_code == 200
    return ride_id


def test_owner_can_hide_cancelled_ride(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
    db_session: Session,
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    ride_id = cancelled_ride(client, csrf_headers)
    before = db_session.scalar(select(func.count()).select_from(Ride))

    response = client.post(
        f"/api/v1/rides/{ride_id}/hide", headers=csrf_headers
    )
    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"

    mine = client.get("/api/v1/rides/mine")
    assert all(item["id"] != ride_id for item in mine.json()["items"])

    stored = db_session.scalar(
        select(Ride).where(Ride.id == uuid.UUID(ride_id))
    )
    assert stored is not None
    assert stored.status == RideStatus.CANCELLED
    assert stored.hidden_from_owner_at is not None
    assert db_session.scalar(select(func.count()).select_from(Ride)) == before

    detail = client.get(f"/api/v1/rides/{ride_id}")
    assert detail.status_code == 200
    assert detail.json()["status"] == "cancelled"


def test_non_owner_cannot_hide_ride(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    ride_id = cancelled_ride(client, csrf_headers)

    register(
        client,
        csrf_headers,
        email="meera@example.com",
        username="meera.nair",
        full_name="Meera Nair",
    )
    login(client, csrf_headers, "meera@example.com")
    forbidden = client.post(
        f"/api/v1/rides/{ride_id}/hide", headers=csrf_headers
    )
    assert forbidden.status_code == 403

    login(client, csrf_headers, "aarohi@example.com")
    mine = client.get("/api/v1/rides/mine")
    assert any(item["id"] == ride_id for item in mine.json()["items"])


def test_scheduled_and_completed_rides_cannot_be_hidden(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
    db_session: Session,
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    scheduled = client.post(
        "/api/v1/rides", json=ride_payload(), headers=csrf_headers
    )
    ride_id = scheduled.json()["id"]

    conflict = client.post(
        f"/api/v1/rides/{ride_id}/hide", headers=csrf_headers
    )
    assert conflict.status_code == 409

    stored = db_session.scalar(
        select(Ride).where(Ride.id == uuid.UUID(ride_id))
    )
    assert stored is not None
    stored.status = RideStatus.COMPLETED
    db_session.commit()

    conflict = client.post(
        f"/api/v1/rides/{ride_id}/hide", headers=csrf_headers
    )
    assert conflict.status_code == 409
    assert client.get(f"/api/v1/rides/{ride_id}").json()["status"] == "completed"


def test_hide_requires_authentication_and_csrf(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    ride_id = cancelled_ride(client, csrf_headers)

    logout = client.post("/api/v1/auth/logout", headers=csrf_headers)
    assert logout.status_code == 200
    fresh_csrf = client.get("/api/v1/auth/csrf")
    fresh_headers = {"X-CSRF-Token": fresh_csrf.json()["csrf_token"]}
    unauthorized = client.post(
        f"/api/v1/rides/{ride_id}/hide", headers=fresh_headers
    )
    assert unauthorized.status_code == 401

    login(client, fresh_headers, "aarohi@example.com")
    no_csrf = client.post(f"/api/v1/rides/{ride_id}/hide", headers={})
    assert no_csrf.status_code == 403


def test_hidden_ride_preserves_relationships_and_other_history(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
    db_session: Session,
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    ride_id = cancelled_ride(client, csrf_headers)

    passenger = register(
        client,
        csrf_headers,
        email="meera@example.com",
        username="meera.nair",
        full_name="Meera Nair",
    )
    db_session.add(
        Booking(
            ride_id=uuid.UUID(ride_id),
            passenger_id=uuid.UUID(str(passenger["id"])),
            seats_booked=1,
            total_price=Decimal("250.00"),
            status=BookingStatus.CANCELLED,
        )
    )
    db_session.add(
        RideRequest(
            passenger_id=uuid.UUID(str(passenger["id"])),
            ride_id=uuid.UUID(ride_id),
            pickup_name="Indiranagar, Bengaluru",
            pickup_latitude=Decimal("12.971900"),
            pickup_longitude=Decimal("77.641200"),
            dropoff_name="Koramangala, Bengaluru",
            dropoff_latitude=Decimal("12.935200"),
            dropoff_longitude=Decimal("77.624500"),
            desired_departure_time=datetime.now(timezone.utc) + timedelta(days=2),
            seats_requested=1,
            status=RideRequestStatus.REJECTED,
        )
    )
    db_session.commit()
    booking_count = db_session.scalar(select(func.count()).select_from(Booking))
    request_count = db_session.scalar(
        select(func.count()).select_from(RideRequest)
    )

    response = client.post(
        f"/api/v1/rides/{ride_id}/hide", headers=csrf_headers
    )
    assert response.status_code == 200
    assert (
        db_session.scalar(select(func.count()).select_from(Booking))
        == booking_count
    )
    assert (
        db_session.scalar(select(func.count()).select_from(RideRequest))
        == request_count
    )

    login(client, csrf_headers, "meera@example.com")
    detail = client.get(f"/api/v1/rides/{ride_id}")
    assert detail.status_code == 200
    assert detail.json()["id"] == ride_id
    assert client.get("/api/v1/rides/mine").json()["total"] == 0
