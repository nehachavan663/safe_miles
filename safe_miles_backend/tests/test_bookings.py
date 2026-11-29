import uuid

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.booking import Booking
from app.models.enums import BookingStatus, RideRequestStatus, RideStatus
from app.models.ride import Ride
from app.models.ride_request import RideRequest
from tests.test_matching_api import (
    create_ride,
    login,
    register_and_login,
    set_gender,
)


def request_join(
    client: TestClient,
    csrf_headers: dict[str, str],
    ride_id: str,
    seats: int = 1,
):
    response = client.post(
        "/api/v1/rides/join-requests",
        json={"ride_id": ride_id, "seats_requested": seats},
        headers=csrf_headers,
    )
    return response


def approve(client, csrf_headers, request_id):
    return client.post(
        f"/api/v1/rides/join-requests/{request_id}/approve",
        headers=csrf_headers,
    )


def driver_and_passenger(client, csrf_headers, *, driver_gender="woman", passenger_gender="woman"):
    register_and_login(
        client,
        csrf_headers,
        email="driver@example.com",
        username="driver.one",
        full_name="Driver One",
        gender=driver_gender,
    )
    ride = create_ride(client, csrf_headers, available_seats=3)
    register_and_login(
        client,
        csrf_headers,
        email="passenger@example.com",
        username="passenger.one",
        full_name="Passenger One",
        gender=passenger_gender,
    )
    return ride


def test_join_request_approval_creates_booking_and_updates_seats(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    created = request_join(client, csrf_headers, ride["id"], seats=2)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["status"] == "pending"
    assert body["seats_requested"] == 2
    assert body["passenger"]["username"] == "passenger.one"
    assert body["driver"] if "driver" in body else True

    login(client, csrf_headers, "driver@example.com")
    incoming = client.get("/api/v1/rides/join-requests/incoming")
    assert incoming.status_code == 200
    assert [item["id"] for item in incoming.json()] == [body["id"]]
    outgoing_as_driver = client.get("/api/v1/rides/join-requests/outgoing")
    assert outgoing_as_driver.json() == []

    approved = approve(client, csrf_headers, body["id"])
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"

    bookings = client.get("/api/v1/rides/bookings/mine")
    assert bookings.status_code == 200
    assert len(bookings.json()) == 1
    booking = bookings.json()[0]
    assert booking["seats_booked"] == 2
    assert booking["status"] == "confirmed"
    assert booking["passenger"]["id"] != booking["ride"]["driver"]["id"]

    stored_ride = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored_ride is not None
    assert stored_ride.available_seats == 1
    stored_request = db_session.get(RideRequest, uuid.UUID(body["id"]))
    assert stored_request is not None
    assert stored_request.status == RideRequestStatus.APPROVED
    assert db_session.scalar(select_count_bookings(ride["id"])) == 1

    login(client, csrf_headers, "passenger@example.com")
    passenger_bookings = client.get("/api/v1/rides/bookings/mine")
    assert [item["id"] for item in passenger_bookings.json()] == [booking["id"]]


def select_count_bookings(ride_id: str):
    from sqlalchemy import func, select

    return (
        select(func.count())
        .select_from(Booking)
        .where(Booking.ride_id == uuid.UUID(ride_id))
    )


def test_duplicate_and_own_ride_requests_rejected(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    first = request_join(client, csrf_headers, ride["id"])
    assert first.status_code == 201
    duplicate = request_join(client, csrf_headers, ride["id"])
    assert duplicate.status_code == 409

    login(client, csrf_headers, "driver@example.com")
    own = request_join(client, csrf_headers, ride["id"])
    assert own.status_code == 403


def test_women_only_authorization_is_server_side(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="driver@example.com",
        username="driver.one",
        full_name="Driver One",
        gender="woman",
    )
    women_ride = create_ride(client, csrf_headers, women_only=True)
    register_and_login(
        client,
        csrf_headers,
        email="ineligible@example.com",
        username="ineligible.one",
        full_name="Ineligible One",
        gender="man",
    )
    forbidden = request_join(client, csrf_headers, women_ride["id"])
    assert forbidden.status_code == 403
    assert "eligibility" in forbidden.json()["detail"].lower()

    set_gender(client, csrf_headers, "woman")
    allowed = request_join(client, csrf_headers, women_ride["id"])
    assert allowed.status_code == 201

    set_gender(client, csrf_headers, "man")
    login(client, csrf_headers, "driver@example.com")
    blocked = approve(client, csrf_headers, allowed.json()["id"])
    assert blocked.status_code == 403
    stored = db_session.get(RideRequest, uuid.UUID(allowed.json()["id"]))
    assert stored is not None
    assert stored.status == RideRequestStatus.PENDING


def test_reject_and_passenger_cancellation(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    first = request_join(client, csrf_headers, ride["id"])
    request_id = first.json()["id"]

    login(client, csrf_headers, "driver@example.com")
    rejected = client.post(
        f"/api/v1/rides/join-requests/{request_id}/reject",
        headers=csrf_headers,
    )
    assert rejected.status_code == 200
    assert rejected.json()["status"] == "rejected"
    assert approve(client, csrf_headers, request_id).status_code == 409

    login(client, csrf_headers, "passenger@example.com")
    second = request_join(client, csrf_headers, ride["id"])
    assert second.status_code == 201
    second_id = second.json()["id"]

    login(client, csrf_headers, "driver@example.com")
    assert approve(client, csrf_headers, second_id).status_code == 200

    login(client, csrf_headers, "passenger@example.com")
    cancelled = client.post(
        f"/api/v1/rides/join-requests/{second_id}/cancel",
        headers=csrf_headers,
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    stored_ride = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored_ride is not None
    assert stored_ride.available_seats == 3
    booking = db_session.scalar(
        select(Booking).where(Booking.ride_id == uuid.UUID(ride["id"]))
    )
    assert booking is not None
    assert booking.status == BookingStatus.CANCELLED


def test_insufficient_seats_and_ride_state_restrictions(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    too_many = request_join(client, csrf_headers, ride["id"], seats=4)
    assert too_many.status_code == 422
    invalid = client.post(
        "/api/v1/rides/join-requests",
        json={"ride_id": ride["id"], "seats_requested": 0},
        headers=csrf_headers,
    )
    assert invalid.status_code == 422

    login(client, csrf_headers, "driver@example.com")
    cancelled = client.post(
        f"/api/v1/rides/{ride['id']}/cancel", headers=csrf_headers
    )
    assert cancelled.status_code == 200
    login(client, csrf_headers, "passenger@example.com")
    late = request_join(client, csrf_headers, ride["id"])
    assert late.status_code == 409


def test_overbooking_is_prevented(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    driver_and_passenger(client, csrf_headers)
    login(client, csrf_headers, "driver@example.com")
    ride_id = create_ride(client, csrf_headers, available_seats=3)["id"]

    login(client, csrf_headers, "passenger@example.com")
    first = request_join(client, csrf_headers, ride_id, seats=2)
    register_and_login(
        client,
        csrf_headers,
        email="second@example.com",
        username="second.passenger",
        full_name="Second Passenger",
        gender="woman",
    )
    second = request_join(client, csrf_headers, ride_id, seats=2)
    assert first.status_code == 201
    assert second.status_code == 201

    login(client, csrf_headers, "driver@example.com")
    first_approval = approve(client, csrf_headers, first.json()["id"])
    assert first_approval.status_code == 200
    second_approval = approve(client, csrf_headers, second.json()["id"])
    assert second_approval.status_code == 409

    stored_ride = db_session.get(Ride, uuid.UUID(ride_id))
    assert stored_ride is not None
    assert stored_ride.available_seats == 1
    assert db_session.scalar(select_count_bookings(ride_id)) == 1


def test_notifications_and_authentication(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    no_csrf = client.post(
        "/api/v1/rides/join-requests",
        json={"ride_id": ride["id"], "seats_requested": 1},
    )
    assert no_csrf.status_code == 403

    created = request_join(client, csrf_headers, ride["id"])
    assert created.status_code == 201
    passenger_notes = client.get("/api/v1/notifications")
    assert len(passenger_notes.json()) == 1
    assert passenger_notes.json()[0]["type"] == "join_request_submitted"

    login(client, csrf_headers, "driver@example.com")
    driver_notes = client.get("/api/v1/notifications")
    assert len(driver_notes.json()) == 1
    note = driver_notes.json()[0]
    assert note["type"] == "join_request_received"
    assert note["is_read"] is False

    other_user = client.post(
        f"/api/v1/notifications/{note['id']}/read", headers=csrf_headers
    )
    assert other_user.status_code == 200

    login(client, csrf_headers, "passenger@example.com")
    forbidden_read = client.post(
        f"/api/v1/notifications/{note['id']}/read", headers=csrf_headers
    )
    assert forbidden_read.status_code == 404

    unauthenticated = TestClient(client.app)
    assert (
        unauthenticated.get("/api/v1/rides/join-requests/incoming").status_code
        == 401
    )


def test_driver_cannot_reduce_seats_below_confirmed_bookings(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    created = request_join(client, csrf_headers, ride["id"], seats=2)
    assert created.status_code == 201

    login(client, csrf_headers, "driver@example.com")
    assert approve(client, csrf_headers, created.json()["id"]).status_code == 200

    reduced = client.patch(
        f"/api/v1/rides/{ride['id']}",
        json={"available_seats": 1},
        headers=csrf_headers,
    )
    assert reduced.status_code == 409
    stored = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored is not None
    assert stored.available_seats == 1


def test_completed_rides_reject_new_requests(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    stored = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored is not None
    stored.status = RideStatus.COMPLETED
    db_session.commit()

    rejected = request_join(client, csrf_headers, ride["id"])
    assert rejected.status_code == 409


def test_passenger_cannot_cancel_another_passengers_request(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    created = request_join(client, csrf_headers, ride["id"])
    assert created.status_code == 201

    register_and_login(
        client,
        csrf_headers,
        email="third@example.com",
        username="third.passenger",
        full_name="Third Passenger",
        gender="woman",
    )
    response = client.post(
        f"/api/v1/rides/join-requests/{created.json()['id']}/cancel",
        headers=csrf_headers,
    )
    assert response.status_code == 403
