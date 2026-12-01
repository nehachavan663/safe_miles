import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.dependencies import WOMEN_ONLY_PLATFORM_MESSAGE
from app.models.booking import Booking
from app.models.enums import BookingStatus, RideRequestStatus, RideStatus
from app.models.ride import Ride
from app.models.ride_request import RideRequest
from app.models.user import User
from tests.conftest import build_registration
from tests.test_matching_api import set_gender

PASSWORD = "StrongPass1!"


def register(
    client: TestClient,
    csrf_headers: dict[str, str],
    *,
    email: str,
    username: str,
    full_name: str,
) -> dict[str, object]:
    response = client.post(
        "/api/v1/auth/register",
        json=build_registration(
            email=email, username=username, full_name=full_name
        ),
        headers=csrf_headers,
    )
    assert response.status_code == 201
    return response.json()


def login(
    client: TestClient,
    csrf_headers: dict[str, str],
    email: str,
    password: str = PASSWORD,
) -> None:
    response = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
        headers=csrf_headers,
    )
    assert response.status_code == 200


def ride_payload(**overrides):
    departure = datetime.now(timezone.utc) + timedelta(days=2)
    payload = {
        "origin_name": "Indiranagar, Bengaluru",
        "origin_latitude": 12.9719,
        "origin_longitude": 77.6412,
        "destination_name": "Koramangala, Bengaluru",
        "destination_latitude": 12.9352,
        "destination_longitude": 77.6245,
        "departure_time": departure.isoformat(),
        "available_seats": 3,
        "price_per_seat": 250.0,
        "vehicle_make": "Honda",
        "vehicle_type": "car",
        "vehicle_plate": "KA01AB1234",
        "women_only": False,
    }
    payload.update(overrides)
    return payload


def test_offering_a_ride_does_not_require_identity_verification(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    response = client.post(
        "/api/v1/rides", json=ride_payload(), headers=csrf_headers
    )
    assert response.status_code == 201
    assert response.json()["driver"]["username"] == "aarohi.sharma"


def test_create_list_filter_and_read_ride(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    set_gender(client, csrf_headers, "woman")

    created = client.post(
        "/api/v1/rides",
        json=ride_payload(women_only=True),
        headers=csrf_headers,
    )
    assert created.status_code == 201
    body = created.json()
    ride_id = body["id"]
    assert body["status"] == "scheduled"
    assert body["women_only"] is True
    assert body["vehicle_make"] == "Honda"
    assert body["vehicle_type"] == "car"
    assert body["vehicle_plate"] == "KA01AB1234"
    assert body["driver"]["full_name"] == "Aarohi Sharma"

    own_list = client.get("/api/v1/rides")
    assert own_list.status_code == 200
    assert all(
        item["driver"]["username"] != "aarohi.sharma"
        for item in own_list.json()["items"]
    )

    mine = client.get("/api/v1/rides/mine")
    assert mine.status_code == 200
    assert mine.json()["items"][0]["id"] == ride_id

    register(
        client,
        csrf_headers,
        email="meera@example.com",
        username="meera.nair",
        full_name="Meera Nair",
    )
    login(client, csrf_headers, "meera@example.com")
    set_gender(client, csrf_headers, "woman")

    listing = client.get(
        "/api/v1/rides",
        params={
            "origin": "indiranagar",
            "destination": "koramangala",
            "women_only": "true",
            "departure_date": datetime.fromisoformat(
                body["departure_time"]
            ).date().isoformat(),
        },
    )
    assert listing.status_code == 200
    assert listing.json()["total"] == 1

    no_match = client.get(
        "/api/v1/rides", params={"origin": "Chennai"}
    )
    assert no_match.json()["total"] == 0

    detail = client.get(f"/api/v1/rides/{ride_id}")
    assert detail.status_code == 200
    assert detail.json()["destination_name"].startswith("Koramangala")

    forbidden = client.patch(
        f"/api/v1/rides/{ride_id}",
        json={"available_seats": 2},
        headers=csrf_headers,
    )
    assert forbidden.status_code == 403

    missing = client.get(
        "/api/v1/rides/00000000-0000-0000-0000-000000000000"
    )
    assert missing.status_code == 404


def test_driver_can_update_and_cancel_ride(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")

    created = client.post(
        "/api/v1/rides", json=ride_payload(), headers=csrf_headers
    )
    ride_id = created.json()["id"]

    updated = client.patch(
        f"/api/v1/rides/{ride_id}",
        json={"available_seats": 2, "price_per_seat": 300},
        headers=csrf_headers,
    )
    assert updated.status_code == 200
    assert updated.json()["available_seats"] == 2
    assert updated.json()["price_per_seat"] == "300.00"

    cancelled = client.post(
        f"/api/v1/rides/{ride_id}/cancel", headers=csrf_headers
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    again = client.post(
        f"/api/v1/rides/{ride_id}/cancel", headers=csrf_headers
    )
    assert again.status_code == 409

    listing = client.get("/api/v1/rides/mine")
    assert listing.json()["items"][0]["status"] == "cancelled"


def test_ride_validation_and_security(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")

    past = client.post(
        "/api/v1/rides",
        json=ride_payload(
            departure_time=(
                datetime.now(timezone.utc) - timedelta(hours=1)
            ).isoformat()
        ),
        headers=csrf_headers,
    )
    assert past.status_code == 422

    same_place = client.post(
        "/api/v1/rides",
        json=ride_payload(
            destination_name="Indiranagar, Bengaluru",
            destination_latitude=12.9719,
            destination_longitude=77.6412,
        ),
        headers=csrf_headers,
    )
    assert same_place.status_code == 422

    too_many = client.post(
        "/api/v1/rides",
        json=ride_payload(available_seats=9),
        headers=csrf_headers,
    )
    assert too_many.status_code == 422

    missing_vehicle_fields = client.post(
        "/api/v1/rides",
        json={
            key: value
            for key, value in ride_payload().items()
            if key not in {"vehicle_make", "vehicle_type"}
        },
        headers=csrf_headers,
    )
    assert missing_vehicle_fields.status_code == 422

    legacy_vehicle_model = client.post(
        "/api/v1/rides",
        json={**ride_payload(), "vehicle_model": "Honda City"},
        headers=csrf_headers,
    )
    assert legacy_vehicle_model.status_code == 201
    assert "vehicle_model" not in legacy_vehicle_model.json()
    assert legacy_vehicle_model.json()["vehicle_make"] == "Honda"
    assert legacy_vehicle_model.json()["vehicle_type"] == "car"

    no_csrf = client.post(
        "/api/v1/rides", json=ride_payload(), headers={}
    )
    assert no_csrf.status_code == 403

    client.post("/api/v1/auth/logout", headers=csrf_headers)
    unauthenticated = client.get("/api/v1/rides")
    assert unauthenticated.status_code == 401


def test_driver_can_delete_own_scheduled_ride(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    created = client.post(
        "/api/v1/rides", json=ride_payload(), headers=csrf_headers
    )
    ride_id = created.json()["id"]

    no_csrf = client.delete(f"/api/v1/rides/{ride_id}", headers={})
    assert no_csrf.status_code == 403

    register(
        client,
        csrf_headers,
        email="meera@example.com",
        username="meera.nair",
        full_name="Meera Nair",
    )
    login(client, csrf_headers, "meera@example.com")
    forbidden = client.delete(
        f"/api/v1/rides/{ride_id}", headers=csrf_headers
    )
    assert forbidden.status_code == 403

    login(client, csrf_headers, "aarohi@example.com")
    deleted = client.delete(
        f"/api/v1/rides/{ride_id}", headers=csrf_headers
    )
    assert deleted.status_code == 200
    assert deleted.json()["status"] == "cancelled"

    repeated = client.delete(
        f"/api/v1/rides/{ride_id}", headers=csrf_headers
    )
    assert repeated.status_code == 200
    assert repeated.json()["status"] == "cancelled"

    mine = client.get("/api/v1/rides/mine")
    assert mine.json()["items"][0]["status"] == "cancelled"


def test_ride_with_confirmed_booking_cannot_be_deleted(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
    db_session: Session,
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    created = client.post(
        "/api/v1/rides", json=ride_payload(), headers=csrf_headers
    )
    ride_id = created.json()["id"]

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
            status=BookingStatus.CONFIRMED,
        )
    )
    db_session.commit()

    login(client, csrf_headers, "aarohi@example.com")
    response = client.delete(
        f"/api/v1/rides/{ride_id}", headers=csrf_headers
    )
    assert response.status_code == 409
    assert "confirmed bookings" in response.json()["detail"]

    # Cancelling a ride with confirmed bookings is allowed:
    # it safely cancels the ride, cancels the bookings, and restores seats.
    cancel_response = client.post(
        f"/api/v1/rides/{ride_id}/cancel", headers=csrf_headers
    )
    assert cancel_response.status_code == 200
    assert cancel_response.json()["status"] == "cancelled"

    cancelled_ride = client.get(f"/api/v1/rides/{ride_id}")
    assert cancelled_ride.json()["status"] == "cancelled"

    # Verify passenger's booking was transitioned to cancelled
    cancelled_booking = db_session.scalar(
        select(Booking).where(Booking.ride_id == uuid.UUID(ride_id))
    )
    assert cancelled_booking.status == BookingStatus.CANCELLED


def test_ride_with_approved_request_cannot_be_deleted(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
    db_session: Session,
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    created = client.post(
        "/api/v1/rides", json=ride_payload(), headers=csrf_headers
    )
    ride_id = created.json()["id"]

    passenger = register(
        client,
        csrf_headers,
        email="meera@example.com",
        username="meera.nair",
        full_name="Meera Nair",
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
            desired_departure_time=datetime.fromisoformat(
                created.json()["departure_time"]
            ),
            seats_requested=1,
            status=RideRequestStatus.APPROVED,
        )
    )
    db_session.commit()

    login(client, csrf_headers, "aarohi@example.com")
    response = client.delete(
        f"/api/v1/rides/{ride_id}", headers=csrf_headers
    )
    assert response.status_code == 409
    assert "approved requests" in response.json()["detail"]

    unchanged = client.get(f"/api/v1/rides/{ride_id}")
    assert unchanged.json()["status"] == "scheduled"


def test_deleted_ride_history_is_preserved(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
    db_session: Session,
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    created = client.post(
        "/api/v1/rides", json=ride_payload(), headers=csrf_headers
    )
    ride_id = uuid.UUID(created.json()["id"])
    before = db_session.scalar(select(func.count()).select_from(Ride))

    deleted = client.delete(f"/api/v1/rides/{ride_id}", headers=csrf_headers)
    assert deleted.status_code == 200
    assert deleted.json()["status"] == "cancelled"

    after = db_session.scalar(select(func.count()).select_from(Ride))
    assert after == before
    stored = db_session.scalar(select(Ride).where(Ride.id == ride_id))
    assert stored is not None
    assert stored.status == RideStatus.CANCELLED


def test_delete_ride_requires_authentication(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    created = client.post(
        "/api/v1/rides", json=ride_payload(), headers=csrf_headers
    )
    ride_id = created.json()["id"]

    logout = client.post("/api/v1/auth/logout", headers=csrf_headers)
    assert logout.status_code == 200

    fresh_csrf = client.get("/api/v1/auth/csrf")
    assert fresh_csrf.status_code == 200
    fresh_headers = {"X-CSRF-Token": fresh_csrf.json()["csrf_token"]}
    response = client.delete(
        f"/api/v1/rides/{ride_id}", headers=fresh_headers
    )
    assert response.status_code == 401

    login(client, fresh_headers, "aarohi@example.com")
    still_scheduled = client.get(f"/api/v1/rides/{ride_id}")
    assert still_scheduled.json()["status"] == "scheduled"


def test_ineligible_driver_cannot_offer_or_switch_to_women_only(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    cleared = client.put(
        "/api/v1/users/me",
        json={"gender": None},
        headers=csrf_headers,
    )
    assert cleared.status_code == 200

    forbidden = client.post(
        "/api/v1/rides",
        json=ride_payload(women_only=True),
        headers=csrf_headers,
    )
    assert forbidden.status_code == 403
    assert forbidden.json()["detail"] == WOMEN_ONLY_PLATFORM_MESSAGE

    open_ride = client.get("/api/v1/rides")
    assert open_ride.status_code == 403
    assert open_ride.json()["detail"] == WOMEN_ONLY_PLATFORM_MESSAGE

    patch = client.patch(
        "/api/v1/rides/00000000-0000-0000-0000-000000000000",
        json={"women_only": True},
        headers=csrf_headers,
    )
    assert patch.status_code == 403
    assert patch.json()["detail"] == WOMEN_ONLY_PLATFORM_MESSAGE

    set_gender(client, csrf_headers, "woman")
    women_ride = client.post(
        "/api/v1/rides",
        json=ride_payload(women_only=True),
        headers=csrf_headers,
    )
    assert women_ride.status_code == 201

    eligible_open_ride = client.post(
        "/api/v1/rides",
        json=ride_payload(women_only=False),
        headers=csrf_headers,
    )
    assert eligible_open_ride.status_code == 201
    switch = client.patch(
        f"/api/v1/rides/{eligible_open_ride.json()['id']}",
        json={"women_only": True},
        headers=csrf_headers,
    )
    assert switch.status_code == 200
    assert switch.json()["women_only"] is True


def test_ineligible_passenger_cannot_view_women_only_rides(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    register(
        client,
        csrf_headers,
        email="driver@example.com",
        username="driver.one",
        full_name="Driver One",
    )
    login(client, csrf_headers, "driver@example.com")
    set_gender(client, csrf_headers, "woman")
    women_ride = client.post(
        "/api/v1/rides",
        json=ride_payload(women_only=True),
        headers=csrf_headers,
    )
    open_ride = client.post(
        "/api/v1/rides",
        json=ride_payload(women_only=False),
        headers=csrf_headers,
    )
    assert women_ride.status_code == 201
    assert open_ride.status_code == 201

    register(
        client,
        csrf_headers,
        email="man@example.com",
        username="man.one",
        full_name="Man One",
    )
    login(client, csrf_headers, "man@example.com")
    set_gender(client, csrf_headers, "man")

    listing = client.get("/api/v1/rides")
    assert listing.status_code == 403
    assert listing.json()["detail"] == WOMEN_ONLY_PLATFORM_MESSAGE


def test_driver_cancelling_ride_notifies_passengers_and_cancels_bookings_and_requests(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
    db_session: Session,
) -> None:
    # 1. Driver creates ride
    login(client, csrf_headers, "aarohi@example.com")
    created = client.post(
        "/api/v1/rides",
        json=ride_payload(available_seats=3),
        headers=csrf_headers,
    )
    ride_id = created.json()["id"]

    # 2. Passenger 1 registers and joins (confirmed booking)
    p1 = register(
        client,
        csrf_headers,
        email="passenger1@example.com",
        username="passenger1",
        full_name="Passenger One",
    )
    login(client, csrf_headers, "passenger1@example.com")
    req1 = client.post(
        "/api/v1/rides/join-requests",
        json={"ride_id": ride_id, "seats_requested": 1},
        headers=csrf_headers,
    )
    assert req1.status_code == 201
    req1_id = req1.json()["id"]

    # Driver accepts passenger 1
    login(client, csrf_headers, "aarohi@example.com")
    acc1 = client.post(
        f"/api/v1/rides/join-requests/{req1_id}/approve",
        headers=csrf_headers,
    )
    assert acc1.status_code == 200

    # 3. Passenger 2 registers and sends request (pending request)
    p2 = register(
        client,
        csrf_headers,
        email="passenger2@example.com",
        username="passenger2",
        full_name="Passenger Two",
    )
    login(client, csrf_headers, "passenger2@example.com")
    req2 = client.post(
        "/api/v1/rides/join-requests",
        json={"ride_id": ride_id, "seats_requested": 1},
        headers=csrf_headers,
    )
    assert req2.status_code == 201
    req2_id = req2.json()["id"]

    # 4. Driver cancels the ride
    login(client, csrf_headers, "aarohi@example.com")
    cancel_res = client.post(
        f"/api/v1/rides/{ride_id}/cancel",
        headers=csrf_headers,
    )
    assert cancel_res.status_code == 200
    assert cancel_res.json()["status"] == "cancelled"

    # Check booking status is cancelled
    b1 = db_session.scalar(
        select(Booking).where(Booking.ride_id == uuid.UUID(ride_id))
    )
    assert b1.status == BookingStatus.CANCELLED

    # Check pending request status is cancelled
    r2 = db_session.scalar(
        select(RideRequest).where(RideRequest.id == uuid.UUID(req2_id))
    )
    assert r2.status == RideRequestStatus.CANCELLED

    # Check notifications for passenger 1
    login(client, csrf_headers, "passenger1@example.com")
    notifs1 = client.get("/api/v1/notifications")
    assert notifs1.status_code == 200
    assert any(n["type"] == "ride_cancelled" for n in notifs1.json())

    # Check notifications for passenger 2
    login(client, csrf_headers, "passenger2@example.com")
    notifs2 = client.get("/api/v1/notifications")
    assert notifs2.status_code == 200
    assert any(n["type"] == "ride_cancelled" for n in notifs2.json())


def test_ride_update_coordinate_validation(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    created = client.post(
        "/api/v1/rides", json=ride_payload(), headers=csrf_headers
    )
    ride_id = created.json()["id"]

    # Reject single coordinate update without matching counterpart
    res1 = client.patch(
        f"/api/v1/rides/{ride_id}",
        json={"origin_latitude": 18.5204},
        headers=csrf_headers,
    )
    assert res1.status_code == 422

    res2 = client.patch(
        f"/api/v1/rides/{ride_id}",
        json={"destination_longitude": 72.8777},
        headers=csrf_headers,
    )
    assert res2.status_code == 422

    # Reject identical origin and destination when both provided
    res3 = client.patch(
        f"/api/v1/rides/{ride_id}",
        json={
            "origin_name": "Same Place",
            "origin_latitude": 18.5204,
            "origin_longitude": 73.8567,
            "destination_name": "Same Place",
            "destination_latitude": 18.5204,
            "destination_longitude": 73.8567,
        },
        headers=csrf_headers,
    )
    assert res3.status_code == 422


def test_second_account_discovers_ride_and_requests_seat(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
    db_session: Session,
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    driver = db_session.scalar(
        select(User).where(User.email == "aarohi@example.com")
    )
    assert driver is not None
    driver.is_verified = True
    driver.verification_status = "approved"
    db_session.commit()

    created = client.post(
        "/api/v1/rides",
        json=ride_payload(
            origin_name="Discovery Origin, Bengaluru",
            destination_name="Discovery Destination, Bengaluru",
            vehicle_make="Custom Make",
            vehicle_type="van",
            available_seats=3,
            price_per_seat=275.5,
            women_only=False,
        ),
        headers=csrf_headers,
    )
    assert created.status_code == 201
    ride_body = created.json()
    ride_id = ride_body["id"]
    assert ride_body["vehicle_make"] == "Custom Make"
    assert ride_body["vehicle_type"] == "van"
    assert ride_body["driver"]["is_verified"] is True
    assert ride_body["driver"]["verification_status"] == "approved"

    register(
        client,
        csrf_headers,
        email="discovery@example.com",
        username="discovery.b",
        full_name="Discovery Account B",
    )
    login(client, csrf_headers, "discovery@example.com")

    find_response = client.get("/api/v1/rides")
    assert find_response.status_code == 200
    find_items = find_response.json()["items"]
    assert ride_id in [item["id"] for item in find_items]
    discovered = next(item for item in find_items if item["id"] == ride_id)
    assert discovered["origin_name"] == ride_body["origin_name"]
    assert discovered["destination_name"] == ride_body["destination_name"]
    assert discovered["departure_time"] == ride_body["departure_time"]
    assert discovered["available_seats"] == 3
    assert discovered["price_per_seat"] == "275.50"
    assert discovered["vehicle_make"] == "Custom Make"
    assert discovered["vehicle_type"] == "van"
    assert discovered["driver"]["is_verified"] is True

    all_response = client.get("/api/v1/rides/all")
    assert all_response.status_code == 200
    assert ride_id in [item["id"] for item in all_response.json()["items"]]

    mine_response = client.get("/api/v1/rides/mine")
    assert mine_response.status_code == 200
    assert mine_response.json()["items"] == []

    departure_date = datetime.fromisoformat(ride_body["departure_time"]).date()
    filtered = client.get(
        "/api/v1/rides",
        params={
            "origin": "Discovery Origin",
            "destination": "Discovery Destination",
            "departure_date": departure_date.isoformat(),
            "min_available_seats": 3,
            "women_only": "false",
            "limit": 10,
            "offset": 0,
        },
    )
    assert filtered.status_code == 200
    assert ride_id in [item["id"] for item in filtered.json()["items"]]

    too_many_seats = client.get(
        "/api/v1/rides",
        params={"origin": "Discovery Origin", "min_available_seats": 4},
    )
    assert ride_id not in [item["id"] for item in too_many_seats.json()["items"]]

    request_response = client.post(
        "/api/v1/rides/join-requests",
        json={"ride_id": ride_id, "seats_requested": 1},
        headers=csrf_headers,
    )
    assert request_response.status_code == 201
    assert request_response.json()["status"] == RideRequestStatus.PENDING
    assert request_response.json()["ride"]["vehicle_make"] == "Custom Make"
    assert request_response.json()["ride"]["vehicle_type"] == "van"

    login(client, csrf_headers, "aarohi@example.com")
    own_request = client.post(
        "/api/v1/rides/join-requests",
        json={"ride_id": ride_id, "seats_requested": 1},
        headers=csrf_headers,
    )
    assert own_request.status_code == 403

    cancelled = client.post(
        f"/api/v1/rides/{ride_id}/cancel", headers=csrf_headers
    )
    assert cancelled.status_code == 200

    login(client, csrf_headers, "discovery@example.com")
    active_ids = [
        item["id"] for item in client.get("/api/v1/rides").json()["items"]
    ]
    all_ids = [
        item["id"] for item in client.get("/api/v1/rides/all").json()["items"]
    ]
    assert ride_id not in active_ids
    assert ride_id not in all_ids
