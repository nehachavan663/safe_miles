import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.booking import Booking
from app.models.enums import BookingStatus, RideRequestStatus, RideStatus
from app.models.ride import Ride
from app.models.ride_request import RideRequest
from tests.test_matching_api import login, register_and_login
from tests.test_rides import ride_payload


def setup_trip(
    client: TestClient,
    csrf_headers: dict[str, str],
    *,
    departure_delta: timedelta = timedelta(minutes=10),
    women_only: bool = False,
) -> dict[str, object]:
    register_and_login(
        client,
        csrf_headers,
        email="driver@example.com",
        username="trip.driver",
        full_name="Trip Driver",
        gender="woman" if women_only else None,
    )
    created = client.post(
        "/api/v1/rides",
        json=ride_payload(
            departure_time=(datetime.now(timezone.utc) + departure_delta).isoformat(),
            women_only=women_only,
        ),
        headers=csrf_headers,
    )
    assert created.status_code == 201, created.text
    ride = created.json()

    register_and_login(
        client,
        csrf_headers,
        email="passenger@example.com",
        username="trip.passenger",
        full_name="Trip Passenger",
        gender="woman",
    )
    request = client.post(
        "/api/v1/rides/join-requests",
        json={"ride_id": ride["id"], "seats_requested": 2},
        headers=csrf_headers,
    )
    assert request.status_code == 201, request.text

    login(client, csrf_headers, "driver@example.com")
    approved = client.post(
        f"/api/v1/rides/join-requests/{request.json()['id']}/approve",
        headers=csrf_headers,
    )
    assert approved.status_code == 200, approved.text
    return {**ride, "request_id": request.json()["id"]}


def test_driver_starts_and_completes_trip_with_participant_updates(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    ride = setup_trip(client, csrf_headers)
    login(client, csrf_headers, "passenger@example.com")

    passenger_trips = client.get("/api/v1/trips")
    assert passenger_trips.status_code == 200
    assert passenger_trips.json()[0]["viewer_role"] == "passenger"
    forbidden_start = client.post(
        f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers
    )
    assert forbidden_start.status_code == 403

    login(client, csrf_headers, "driver@example.com")
    driver_trips = client.get("/api/v1/trips")
    assert len(driver_trips.json()) == 1
    assert driver_trips.json()[0]["viewer_role"] == "driver"
    assert driver_trips.json()[0]["vehicle_make"] == "Honda"
    assert driver_trips.json()[0]["vehicle_type"] == "car"

    started = client.post(
        f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers
    )
    assert started.status_code == 200, started.text
    assert started.json()["status"] == RideStatus.IN_PROGRESS.value
    assert started.json()["started_at"] is not None
    assert client.post(
        f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers
    ).status_code == 409

    login(client, csrf_headers, "passenger@example.com")
    passenger_view = client.get(f"/api/v1/trips/{ride['id']}")
    assert passenger_view.json()["status"] == "in_progress"
    assert client.post(
        f"/api/v1/trips/{ride['id']}/complete", headers=csrf_headers
    ).status_code == 403

    login(client, csrf_headers, "driver@example.com")
    completed = client.post(
        f"/api/v1/trips/{ride['id']}/complete", headers=csrf_headers
    )
    assert completed.status_code == 200, completed.text
    assert completed.json()["status"] == RideStatus.COMPLETED.value
    assert completed.json()["completed_at"] is not None
    assert completed.json()["bookings"][0]["status"] == BookingStatus.COMPLETED.value
    assert client.post(
        f"/api/v1/trips/{ride['id']}/complete", headers=csrf_headers
    ).status_code == 409
    assert client.post(
        f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers
    ).status_code == 409


def test_trips_are_filtered_by_participation(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    ride = setup_trip(client, csrf_headers)
    login(client, csrf_headers, "driver@example.com")
    client.post(
        "/api/v1/rides", json=ride_payload(), headers=csrf_headers
    )

    register_and_login(
        client,
        csrf_headers,
        email="outsider@example.com",
        username="trip.outsider",
        full_name="Trip Outsider",
        gender="woman",
    )
    outsider_list = client.get("/api/v1/trips")
    assert outsider_list.json() == []
    assert (
        client.get(f"/api/v1/trips/{ride['id']}").status_code == 404
    )
    assert (
        client.post(
            f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers
        ).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/v1/trips/{ride['id']}/complete", headers=csrf_headers
        ).status_code
        == 404
    )

    login(client, csrf_headers, "driver@example.com")
    ids = {item["id"] for item in client.get("/api/v1/trips").json()}
    assert ids == {ride["id"]}


def test_start_window_and_cancelled_rides_cannot_start(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    setup_trip(client, csrf_headers, departure_delta=timedelta(days=7))
    login(client, csrf_headers, "driver@example.com")
    ride_id = client.get("/api/v1/trips").json()[0]["id"]
    early = client.post(f"/api/v1/trips/{ride_id}/start", headers=csrf_headers)
    assert early.status_code == 409
    assert "departure window" in early.json()["detail"]

    cancelled = client.post(
        "/api/v1/rides", json=ride_payload(), headers=csrf_headers
    )
    cancelled_id = cancelled.json()["id"]
    client.post(
        f"/api/v1/rides/{cancelled_id}/cancel", headers=csrf_headers
    )
    response = client.post(
        f"/api/v1/trips/{cancelled_id}/start", headers=csrf_headers
    )
    assert response.status_code in (404, 409)


def test_trip_notifications_reach_only_participants(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    ride = setup_trip(client, csrf_headers)
    login(client, csrf_headers, "driver@example.com")
    client.post(f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers)
    client.post(f"/api/v1/trips/{ride['id']}/complete", headers=csrf_headers)
    assert (
        client.post(
            f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers
        ).status_code
        == 409
    )
    assert (
        client.post(
            f"/api/v1/trips/{ride['id']}/complete", headers=csrf_headers
        ).status_code
        == 409
    )

    for email in ("driver@example.com", "passenger@example.com"):
        login(client, csrf_headers, email)
        types = [
            item["type"]
            for item in client.get("/api/v1/notifications").json()
        ]
        assert types.count("trip_started") == 1
        assert types.count("trip_completed") == 1

    register_and_login(
        client,
        csrf_headers,
        email="outsider@example.com",
        username="trip.outsider",
        full_name="Trip Outsider",
        gender="woman",
    )
    assert client.get("/api/v1/notifications").json() == []


def test_booking_cancellation_notifies_both_participants(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    ride = setup_trip(client, csrf_headers)
    login(client, csrf_headers, "passenger@example.com")
    response = client.post(
        f"/api/v1/rides/join-requests/{ride['request_id']}/cancel",
        headers=csrf_headers,
    )
    assert response.status_code == 200, response.text
    types = {item["type"] for item in client.get("/api/v1/notifications").json()}
    assert "booking_cancelled" in types


def test_booking_cannot_be_cancelled_after_trip_starts_or_completes(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    ride = setup_trip(client, csrf_headers)
    login(client, csrf_headers, "driver@example.com")
    started = client.post(
        f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers
    )
    assert started.status_code == 200, started.text

    login(client, csrf_headers, "passenger@example.com")
    after_start = client.post(
        f"/api/v1/rides/join-requests/{ride['request_id']}/cancel",
        headers=csrf_headers,
    )
    assert after_start.status_code == 409
    assert "already started" in after_start.json()["detail"].lower()

    login(client, csrf_headers, "driver@example.com")
    completed = client.post(
        f"/api/v1/trips/{ride['id']}/complete", headers=csrf_headers
    )
    assert completed.status_code == 200, completed.text

    login(client, csrf_headers, "passenger@example.com")
    after_complete = client.post(
        f"/api/v1/rides/join-requests/{ride['request_id']}/cancel",
        headers=csrf_headers,
    )
    assert after_complete.status_code == 409

    stored = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored is not None
    assert stored.status == RideStatus.COMPLETED
    assert stored.available_seats == 1
    request = db_session.get(RideRequest, uuid.UUID(ride["request_id"]))
    assert request is not None
    assert request.status == RideRequestStatus.APPROVED
    booking = db_session.scalar(
        select(Booking).where(Booking.ride_id == uuid.UUID(ride["id"]))
    )
    assert booking is not None
    assert booking.status == BookingStatus.COMPLETED


def test_cancelled_booking_is_hidden_from_trip_lifecycle(
    client: TestClient, csrf_headers: dict[str, str]
) -> None:
    ride = setup_trip(client, csrf_headers)
    login(client, csrf_headers, "passenger@example.com")
    cancelled = client.post(
        f"/api/v1/rides/join-requests/{ride['request_id']}/cancel",
        headers=csrf_headers,
    )
    assert cancelled.status_code == 200

    assert client.get("/api/v1/trips").json() == []
    assert client.get(f"/api/v1/trips/{ride['id']}").status_code == 404

    login(client, csrf_headers, "driver@example.com")
    assert client.get("/api/v1/trips").json() == []
    assert client.get(f"/api/v1/trips/{ride['id']}").status_code == 404


def test_start_window_rejects_departures_already_in_the_past(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    ride = setup_trip(client, csrf_headers)
    login(client, csrf_headers, "driver@example.com")
    stored = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored is not None
    stored.departure_time = datetime.now(timezone.utc) - timedelta(minutes=45)
    db_session.commit()

    response = client.post(
        f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers
    )
    assert response.status_code == 409
    assert "departure window" in response.json()["detail"].lower()


def test_trip_requires_a_confirmed_passenger(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="driver@example.com",
        username="trip.driver",
        full_name="Trip Driver",
    )
    created = client.post(
        "/api/v1/rides",
        json=ride_payload(
            departure_time=(
                datetime.now(timezone.utc) + timedelta(minutes=10)
            ).isoformat()
        ),
        headers=csrf_headers,
    )
    assert created.status_code == 201, created.text
    ride_id = created.json()["id"]

    assert (
        client.post(
            f"/api/v1/trips/{ride_id}/start", headers=csrf_headers
        ).status_code
        == 404
    )

    register_and_login(
        client,
        csrf_headers,
        email="pending@example.com",
        username="trip.pending",
        full_name="Pending Passenger",
        gender="woman",
    )
    request = client.post(
        "/api/v1/rides/join-requests",
        json={"ride_id": ride_id, "seats_requested": 1},
        headers=csrf_headers,
    )
    assert request.status_code == 201, request.text

    login(client, csrf_headers, "driver@example.com")
    assert (
        client.post(
            f"/api/v1/trips/{ride_id}/start", headers=csrf_headers
        ).status_code
        == 404
    )

    rejected = client.post(
        f"/api/v1/rides/join-requests/{request.json()['id']}/reject",
        headers=csrf_headers,
    )
    assert rejected.status_code == 200, rejected.text
    assert (
        client.post(
            f"/api/v1/trips/{ride_id}/start", headers=csrf_headers
        ).status_code
        == 404
    )


def test_invalid_trip_transitions_are_rejected(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    ride = setup_trip(client, csrf_headers)
    login(client, csrf_headers, "driver@example.com")

    complete_upcoming = client.post(
        f"/api/v1/trips/{ride['id']}/complete", headers=csrf_headers
    )
    assert complete_upcoming.status_code == 409
    assert "only a started trip" in complete_upcoming.json()["detail"].lower()

    assert (
        client.post(
            f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers
        ).status_code
        == 409
    )
    assert (
        client.post(
            f"/api/v1/trips/{ride['id']}/complete", headers=csrf_headers
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/v1/trips/{ride['id']}/complete", headers=csrf_headers
        ).status_code
        == 409
    )
    assert (
        client.post(
            f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers
        ).status_code
        == 409
    )


def test_trip_notifications_exclude_pending_and_rejected_requesters(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    ride = setup_trip(client, csrf_headers)

    register_and_login(
        client,
        csrf_headers,
        email="pending@example.com",
        username="trip.pending",
        full_name="Pending Passenger",
        gender="woman",
    )
    pending = client.post(
        "/api/v1/rides/join-requests",
        json={"ride_id": ride["id"], "seats_requested": 1},
        headers=csrf_headers,
    )
    assert pending.status_code == 201, pending.text

    register_and_login(
        client,
        csrf_headers,
        email="rejected@example.com",
        username="trip.rejected",
        full_name="Rejected Passenger",
        gender="woman",
    )
    rejected = client.post(
        "/api/v1/rides/join-requests",
        json={"ride_id": ride["id"], "seats_requested": 1},
        headers=csrf_headers,
    )
    assert rejected.status_code == 201, rejected.text

    login(client, csrf_headers, "driver@example.com")
    decision = client.post(
        f"/api/v1/rides/join-requests/{rejected.json()['id']}/reject",
        headers=csrf_headers,
    )
    assert decision.status_code == 200, decision.text
    assert (
        client.post(
            f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/v1/trips/{ride['id']}/complete", headers=csrf_headers
        ).status_code
        == 200
    )

    for email in ("pending@example.com", "rejected@example.com"):
        login(client, csrf_headers, email)
        notifications = client.get("/api/v1/notifications").json()
        types = [item["type"] for item in notifications]
        assert "trip_started" not in types
        assert "trip_completed" not in types
        assert client.get("/api/v1/trips").json() == []
        assert client.get(f"/api/v1/trips/{ride['id']}").status_code == 404
