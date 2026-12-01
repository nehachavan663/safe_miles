import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.booking import Booking
from app.models.enums import BookingStatus, RideRequestStatus, RideStatus
from app.models.ride import Ride
from app.models.ride_request import RideRequest
from app.models.user import User
from app.services.booking_service import (
    InvalidRequestStateError,
    InvalidRideStateError,
    RideForbiddenError,
    cancel_request,
    decide_request,
)
from app.services.seat_service import committed_seat_total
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
    assert (
        forbidden.json()["detail"]
        == "Sorry, Safe Miles is currently available only to women."
    )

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


def test_mark_all_notifications_read_only_affects_caller(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    created = request_join(client, csrf_headers, ride["id"])
    assert created.status_code == 201

    login(client, csrf_headers, "driver@example.com")
    marked = client.post(
        "/api/v1/notifications/read-all", headers=csrf_headers
    )
    assert marked.status_code == 200, marked.text
    assert len(marked.json()) == 1
    assert all(item["is_read"] for item in marked.json())

    driver_notes = client.get("/api/v1/notifications").json()
    assert all(item["is_read"] for item in driver_notes)

    login(client, csrf_headers, "passenger@example.com")
    passenger_notes = client.get("/api/v1/notifications").json()
    assert len(passenger_notes) == 1
    assert all(not item["is_read"] for item in passenger_notes)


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


def test_seat_availability_is_recomputed_from_confirmed_bookings(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    first = request_join(client, csrf_headers, ride["id"], seats=2)
    assert first.status_code == 201

    login(client, csrf_headers, "driver@example.com")
    assert approve(client, csrf_headers, first.json()["id"]).status_code == 200

    stored_ride = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored_ride is not None
    stored_ride.available_seats = 0
    db_session.commit()

    register_and_login(
        client,
        csrf_headers,
        email="second@example.com",
        username="second.passenger",
        full_name="Second Passenger",
        gender="woman",
    )
    second = request_join(client, csrf_headers, ride["id"], seats=1)
    assert second.status_code == 201, second.text

    login(client, csrf_headers, "driver@example.com")
    assert approve(client, csrf_headers, second.json()["id"]).status_code == 200

    stored_ride = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored_ride is not None
    assert stored_ride.capacity_seats == 3
    assert stored_ride.available_seats == 0

    register_and_login(
        client,
        csrf_headers,
        email="third@example.com",
        username="third.passenger",
        full_name="Third Passenger",
        gender="woman",
    )
    third = request_join(client, csrf_headers, ride["id"], seats=1)
    assert third.status_code == 422


def test_cancelling_booking_restores_actual_available_seats(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    created = request_join(client, csrf_headers, ride["id"], seats=2)
    login(client, csrf_headers, "driver@example.com")
    assert approve(client, csrf_headers, created.json()["id"]).status_code == 200

    stored_ride = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored_ride is not None
    stored_ride.available_seats = 0
    db_session.commit()

    login(client, csrf_headers, "passenger@example.com")
    cancelled = client.post(
        f"/api/v1/rides/join-requests/{created.json()['id']}/cancel",
        headers=csrf_headers,
    )
    assert cancelled.status_code == 200, cancelled.text

    stored_ride = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored_ride is not None
    assert stored_ride.available_seats == 3
    assert committed_seat_total(db_session, uuid.UUID(ride["id"])) == 0


def test_ride_edit_uses_total_capacity_and_keeps_remaining_seats_consistent(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    created = request_join(client, csrf_headers, ride["id"], seats=2)
    login(client, csrf_headers, "driver@example.com")
    assert approve(client, csrf_headers, created.json()["id"]).status_code == 200

    unchanged_capacity = client.patch(
        f"/api/v1/rides/{ride['id']}",
        json={"available_seats": 3},
        headers=csrf_headers,
    )
    assert unchanged_capacity.status_code == 200, unchanged_capacity.text
    assert unchanged_capacity.json()["available_seats"] == 1
    assert unchanged_capacity.json()["capacity_seats"] == 3

    exact_capacity = client.patch(
        f"/api/v1/rides/{ride['id']}",
        json={"available_seats": 2},
        headers=csrf_headers,
    )
    assert exact_capacity.status_code == 200, exact_capacity.text
    assert exact_capacity.json()["available_seats"] == 0
    assert exact_capacity.json()["capacity_seats"] == 2

    too_small = client.patch(
        f"/api/v1/rides/{ride['id']}",
        json={"available_seats": 1},
        headers=csrf_headers,
    )
    assert too_small.status_code == 409

    stored_ride = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored_ride is not None
    assert stored_ride.capacity_seats == 2
    assert stored_ride.available_seats == 0


def test_approval_rechecks_live_ride_state(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    created = request_join(client, csrf_headers, ride["id"])
    assert created.status_code == 201

    stored_ride = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored_ride is not None
    stored_ride.status = RideStatus.CANCELLED
    db_session.commit()

    login(client, csrf_headers, "driver@example.com")
    assert approve(client, csrf_headers, created.json()["id"]).status_code == 409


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


def test_decide_request_rechecks_current_request_state(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    created = request_join(client, csrf_headers, ride["id"])
    assert created.status_code == 201
    request_id = uuid.UUID(created.json()["id"])

    stale = db_session.get(RideRequest, request_id)
    assert stale is not None
    stale.status = RideRequestStatus.CANCELLED
    db_session.commit()

    driver = db_session.scalar(
        select(User).where(User.email == "driver@example.com")
    )
    assert driver is not None
    with pytest.raises(InvalidRequestStateError):
        decide_request(db_session, driver, request_id, True)

    assert db_session.scalar(select_count_bookings(ride["id"])) == 0


def test_cancel_request_rechecks_current_ride_state(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    created = request_join(client, csrf_headers, ride["id"])
    assert created.status_code == 201
    login(client, csrf_headers, "driver@example.com")
    assert approve(client, csrf_headers, created.json()["id"]).status_code == 200

    stored_ride = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored_ride is not None
    stored_ride.started_at = datetime.now(timezone.utc)
    db_session.commit()

    passenger = db_session.scalar(
        select(User).where(User.email == "passenger@example.com")
    )
    assert passenger is not None
    with pytest.raises(InvalidRideStateError):
        cancel_request(db_session, passenger, uuid.UUID(created.json()["id"]))

    booking = db_session.scalar(
        select(Booking).where(Booking.ride_id == uuid.UUID(ride["id"]))
    )
    assert booking is not None
    assert booking.status == BookingStatus.CONFIRMED
    stored_ride = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored_ride is not None
    assert stored_ride.available_seats == 2


def test_gender_change_is_blocked_while_women_only_booking_is_active(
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
    ride = create_ride(client, csrf_headers, women_only=True)
    register_and_login(
        client,
        csrf_headers,
        email="passenger@example.com",
        username="passenger.one",
        full_name="Passenger One",
        gender="woman",
    )
    created = request_join(client, csrf_headers, ride["id"])
    assert created.status_code == 201
    login(client, csrf_headers, "driver@example.com")
    assert approve(client, csrf_headers, created.json()["id"]).status_code == 200

    login(client, csrf_headers, "passenger@example.com")
    response = client.put(
        "/api/v1/users/me", json={"gender": "man"}, headers=csrf_headers
    )
    assert response.status_code == 409
    assert "women-only" in response.json()["detail"].lower()

    passenger = db_session.scalar(
        select(User).where(User.email == "passenger@example.com")
    )
    assert passenger is not None
    assert passenger.gender == "woman"


def test_gender_change_is_blocked_for_active_women_only_driver_ride(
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
    create_ride(client, csrf_headers, women_only=True)

    response = client.put(
        "/api/v1/users/me", json={"gender": "man"}, headers=csrf_headers
    )
    assert response.status_code == 409
    driver = db_session.scalar(
        select(User).where(User.email == "driver@example.com")
    )
    assert driver is not None
    assert driver.gender == "woman"


def test_women_only_update_rejects_ineligible_confirmed_passenger(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    created = request_join(client, csrf_headers, ride["id"])
    assert created.status_code == 201
    login(client, csrf_headers, "driver@example.com")
    assert approve(client, csrf_headers, created.json()["id"]).status_code == 200

    stored = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored is not None
    stored.women_only = True
    passenger = db_session.scalar(
        select(User).where(User.email == "passenger@example.com")
    )
    assert passenger is not None
    passenger.gender = "man"
    db_session.commit()

    response = client.patch(
        f"/api/v1/rides/{ride['id']}",
        json={"women_only": True},
        headers=csrf_headers,
    )
    assert response.status_code == 409
    assert "eligibility" in response.json()["detail"].lower()
    stored = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored is not None
    assert stored.women_only is True


def test_non_owner_cannot_approve_request(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    created = request_join(client, csrf_headers, ride["id"])
    assert created.status_code == 201

    assert approve(client, csrf_headers, created.json()["id"]).status_code == 403

    login(client, csrf_headers, "driver@example.com")
    assert approve(client, csrf_headers, created.json()["id"]).status_code == 200


def test_driver_cannot_decide_on_legacy_self_request(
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
    ride = create_ride(client, csrf_headers, available_seats=3)
    driver = db_session.scalar(
        select(User).where(User.email == "driver@example.com")
    )
    assert driver is not None
    ride_row = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert ride_row is not None

    request = RideRequest(
        passenger_id=driver.id,
        ride_id=ride_row.id,
        pickup_name=ride_row.origin_name,
        pickup_latitude=ride_row.origin_latitude,
        pickup_longitude=ride_row.origin_longitude,
        dropoff_name=ride_row.destination_name,
        dropoff_latitude=ride_row.destination_latitude,
        dropoff_longitude=ride_row.destination_longitude,
        desired_departure_time=ride_row.departure_time,
        seats_requested=1,
        status=RideRequestStatus.PENDING,
    )
    db_session.add(request)
    db_session.commit()

    with pytest.raises(RideForbiddenError):
        decide_request(db_session, driver, request.id, True)


def test_past_rides_reject_new_requests(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    stored = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored is not None
    stored.departure_time = datetime.now(timezone.utc) - timedelta(minutes=1)
    db_session.commit()

    response = request_join(client, csrf_headers, ride["id"])
    assert response.status_code == 409


def test_rejected_and_withdrawn_requests_do_not_reserve_seats(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    ride = driver_and_passenger(client, csrf_headers)

    first = request_join(client, csrf_headers, ride["id"], seats=2)
    assert first.status_code == 201
    login(client, csrf_headers, "driver@example.com")
    rejected = client.post(
        f"/api/v1/rides/join-requests/{first.json()['id']}/reject",
        headers=csrf_headers,
    )
    assert rejected.status_code == 200

    stored = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored is not None
    assert stored.available_seats == 3
    assert committed_seat_total(db_session, stored.id) == 0
    assert db_session.scalar(select_count_bookings(ride["id"])) == 0

    login(client, csrf_headers, "passenger@example.com")
    second = request_join(client, csrf_headers, ride["id"], seats=2)
    assert second.status_code == 201
    withdrawn = client.post(
        f"/api/v1/rides/join-requests/{second.json()['id']}/cancel",
        headers=csrf_headers,
    )
    assert withdrawn.status_code == 200

    db_session.expire_all()
    stored = db_session.get(Ride, uuid.UUID(ride["id"]))
    assert stored is not None
    assert stored.available_seats == 3
    assert committed_seat_total(db_session, stored.id) == 0
    assert db_session.scalar(select_count_bookings(ride["id"])) == 0


def test_ride_cancel_notifies_only_pending_and_approved_passengers(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    ride = driver_and_passenger(client, csrf_headers)
    pending = request_join(client, csrf_headers, ride["id"])
    assert pending.status_code == 201

    register_and_login(
        client,
        csrf_headers,
        email="second@example.com",
        username="second.passenger",
        full_name="Second Passenger",
        gender="woman",
    )
    rejected = request_join(client, csrf_headers, ride["id"])
    assert rejected.status_code == 201

    login(client, csrf_headers, "driver@example.com")
    rejected_response = client.post(
        f"/api/v1/rides/join-requests/{rejected.json()['id']}/reject",
        headers=csrf_headers,
    )
    assert rejected_response.status_code == 200
    cancelled = client.post(
        f"/api/v1/rides/{ride['id']}/cancel", headers=csrf_headers
    )
    assert cancelled.status_code == 200

    driver_notes = client.get("/api/v1/notifications").json()
    assert any(note["type"] == "ride_cancelled" for note in driver_notes)

    login(client, csrf_headers, "passenger@example.com")
    pending_notes = client.get("/api/v1/notifications").json()
    assert any(note["type"] == "ride_cancelled" for note in pending_notes)

    login(client, csrf_headers, "second@example.com")
    rejected_notes = client.get("/api/v1/notifications").json()
    assert not any(note["type"] == "ride_cancelled" for note in rejected_notes)
