import uuid

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.booking import Booking
from app.models.enums import BookingStatus, RideRequestStatus, RideStatus
from app.models.ride import Ride
from app.models.ride_request import RideRequest
from tests.test_matching_api import (
    DESTINATION_NAME,
    PICKUP_NAME,
    create_ride,
    find_matches,
    login,
    register_and_login,
)

DRIVER_EMAIL = "driver.e2e@example.com"
PASSENGER_EMAIL = "passenger.e2e@example.com"


def request_join(
    client: TestClient,
    csrf_headers: dict[str, str],
    ride_id: str,
    seats: int,
):
    return client.post(
        "/api/v1/rides/join-requests",
        json={"ride_id": ride_id, "seats_requested": seats},
        headers=csrf_headers,
    )


def decide(
    client: TestClient,
    csrf_headers: dict[str, str],
    request_id: str,
    decision: str,
):
    return client.post(
        f"/api/v1/rides/join-requests/{request_id}/{decision}",
        headers=csrf_headers,
    )


def test_two_accounts_offer_find_request_and_driver_decision_flow(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email=DRIVER_EMAIL,
        username="driver.e2e",
        full_name="Driver E2E",
        gender="woman",
    )

    approved_ride = create_ride(
        client,
        csrf_headers,
        women_only=True,
        available_seats=3,
    )
    rejected_ride = create_ride(
        client,
        csrf_headers,
        women_only=True,
        available_seats=2,
    )

    register_and_login(
        client,
        csrf_headers,
        email=PASSENGER_EMAIL,
        username="passenger.e2e",
        full_name="Passenger E2E",
        gender="woman",
    )

    results = find_matches(client, women_only=True)
    assert results["search"]["women_only"] is True
    assert results["search"]["women_only_eligible"] is True
    assert results["total_matches"] >= 2

    matches = {item["ride_id"]: item for item in results["matches"]}
    assert approved_ride["id"] in matches
    assert rejected_ride["id"] in matches

    approved_match = matches[approved_ride["id"]]
    assert approved_match["driver"]["username"] == "driver.e2e"
    assert approved_match["origin_name"] == PICKUP_NAME
    assert approved_match["destination_name"] == DESTINATION_NAME
    assert approved_match["vehicle_make"] == "Honda"
    assert approved_match["vehicle_type"] == "car"
    assert approved_match["women_only"] is True
    assert approved_match["available_seats"] == 3
    assert 0 <= approved_match["compatibility_score"] <= 100
    assert approved_match["explanations"]

    first_request = request_join(
        client, csrf_headers, approved_ride["id"], seats=2
    )
    assert first_request.status_code == 201, first_request.text
    first_body = first_request.json()
    assert first_body["status"] == RideRequestStatus.PENDING
    assert first_body["seats_requested"] == 2
    assert first_body["passenger"]["username"] == "passenger.e2e"

    login(client, csrf_headers, DRIVER_EMAIL)
    incoming = client.get("/api/v1/rides/join-requests/incoming")
    assert incoming.status_code == 200
    assert [item["id"] for item in incoming.json()] == [first_body["id"]]

    approved = decide(
        client, csrf_headers, first_body["id"], "approve"
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == RideRequestStatus.APPROVED

    driver_bookings = client.get("/api/v1/rides/bookings/mine")
    assert driver_bookings.status_code == 200
    assert len(driver_bookings.json()) == 1
    booking = driver_bookings.json()[0]
    assert booking["seats_booked"] == 2
    assert booking["total_price"] == "500.00"
    assert booking["status"] == BookingStatus.CONFIRMED

    stored_approved_ride = db_session.get(Ride, uuid.UUID(approved_ride["id"]))
    assert stored_approved_ride is not None
    assert stored_approved_ride.available_seats == 1
    assert stored_approved_ride.status == RideStatus.SCHEDULED

    login(client, csrf_headers, PASSENGER_EMAIL)
    outgoing = client.get("/api/v1/rides/join-requests/outgoing")
    assert [item["id"] for item in outgoing.json()] == [first_body["id"]]
    assert outgoing.json()[0]["status"] == RideRequestStatus.APPROVED
    passenger_bookings = client.get("/api/v1/rides/bookings/mine")
    assert [item["id"] for item in passenger_bookings.json()] == [booking["id"]]

    second_request = request_join(
        client, csrf_headers, rejected_ride["id"], seats=1
    )
    assert second_request.status_code == 201, second_request.text
    second_body = second_request.json()
    assert second_body["status"] == RideRequestStatus.PENDING

    login(client, csrf_headers, DRIVER_EMAIL)
    rejected = decide(
        client, csrf_headers, second_body["id"], "reject"
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["status"] == RideRequestStatus.REJECTED

    stored_rejected_ride = db_session.get(Ride, uuid.UUID(rejected_ride["id"]))
    assert stored_rejected_ride is not None
    assert stored_rejected_ride.available_seats == 2
    assert db_session.get(RideRequest, uuid.UUID(second_body["id"])).status == (
        RideRequestStatus.REJECTED
    )
    assert client.get("/api/v1/rides/bookings/mine").json() == [
        booking
    ]

    login(client, csrf_headers, PASSENGER_EMAIL)
    final_outgoing = {
        item["id"]: item["status"]
        for item in client.get("/api/v1/rides/join-requests/outgoing").json()
    }
    assert final_outgoing == {
        first_body["id"]: RideRequestStatus.APPROVED,
        second_body["id"]: RideRequestStatus.REJECTED,
    }
    assert [
        item["id"] for item in client.get("/api/v1/rides/bookings/mine").json()
    ] == [booking["id"]]
    assert (
        db_session.query(Booking)
        .filter(
            Booking.ride_id.in_(
                [uuid.UUID(approved_ride["id"]), uuid.UUID(rejected_ride["id"])]
            )
        )
        .count()
        == 1
    )
