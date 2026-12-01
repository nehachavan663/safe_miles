import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import WOMEN_ONLY_PLATFORM_MESSAGE
from app.models.enums import RideRequestStatus, RideStatus
from app.models.ride import Ride
from app.models.ride_request import RideRequest
from app.models.user import User
from tests.conftest import build_registration

PASSWORD = "StrongPass1!"
BASE_TIME = datetime.now(timezone.utc) + timedelta(days=7)

PICKUP_NAME = "Indiranagar, Bengaluru"
PICKUP_LAT = 12.9719
PICKUP_LON = 77.6412
DESTINATION_NAME = "Koramangala, Bengaluru"
DESTINATION_LAT = 12.9352
DESTINATION_LON = 77.6245

NEAR_ORIGIN = (12.9745, 77.6425)
NEAR_DESTINATION = (12.9360, 77.6255)
FAR_ORIGIN = (12.9900, 77.6600)
FAR_DESTINATION = (12.9500, 77.6500)
DELHI_PICKUP = (28.6139, 77.2090)
DELHI_DESTINATION = (28.5355, 77.3910)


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
            email=email,
            username=username,
            full_name=full_name,
        ),
        headers=csrf_headers,
    )
    assert response.status_code == 201, response.text
    return response.json()


def login(
    client: TestClient,
    csrf_headers: dict[str, str],
    email: str,
) -> None:
    response = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": PASSWORD},
        headers=csrf_headers,
    )
    assert response.status_code == 200, response.text


def set_gender(
    client: TestClient,
    csrf_headers: dict[str, str],
    gender: str,
) -> None:
    response = client.put(
        "/api/v1/users/me",
        json={"gender": gender},
        headers=csrf_headers,
    )
    assert response.status_code == 200, response.text


def register_and_login(
    client: TestClient,
    csrf_headers: dict[str, str],
    *,
    email: str,
    username: str,
    full_name: str,
    gender: str | None = None,
) -> dict[str, object]:
    user = register(
        client,
        csrf_headers,
        email=email,
        username=username,
        full_name=full_name,
    )
    login(client, csrf_headers, email)
    if gender is not None:
        set_gender(client, csrf_headers, gender)
    return user


def ride_payload(
    *,
    origin: tuple[float, float] = NEAR_ORIGIN,
    destination: tuple[float, float] = NEAR_DESTINATION,
    departure_time: datetime = BASE_TIME,
    available_seats: int = 3,
    women_only: bool = False,
    origin_name: str = PICKUP_NAME,
    destination_name: str = DESTINATION_NAME,
) -> dict[str, object]:
    return {
        "origin_name": origin_name,
        "origin_latitude": origin[0],
        "origin_longitude": origin[1],
        "destination_name": destination_name,
        "destination_latitude": destination[0],
        "destination_longitude": destination[1],
        "departure_time": departure_time.isoformat(),
        "available_seats": available_seats,
        "price_per_seat": 250.0,
        "vehicle_make": "Honda",
        "vehicle_type": "car",
        "vehicle_plate": "KA01AB1234",
        "women_only": women_only,
    }


def create_ride(
    client: TestClient,
    csrf_headers: dict[str, str],
    **overrides: object,
) -> dict[str, object]:
    response = client.post(
        "/api/v1/rides",
        json=ride_payload(**overrides),
        headers=csrf_headers,
    )
    assert response.status_code == 201, response.text
    return response.json()


def match_payload(
    *,
    pickup: tuple[float, float] = (PICKUP_LAT, PICKUP_LON),
    destination: tuple[float, float] = (DESTINATION_LAT, DESTINATION_LON),
    departure_time: datetime = BASE_TIME,
    flexibility: int = 30,
    seats: int = 1,
    women_only: bool = False,
) -> dict[str, object]:
    return {
        "pickup_name": PICKUP_NAME,
        "pickup_latitude": pickup[0],
        "pickup_longitude": pickup[1],
        "destination_name": DESTINATION_NAME,
        "destination_latitude": destination[0],
        "destination_longitude": destination[1],
        "desired_departure_time": departure_time.isoformat(),
        "time_flexibility_minutes": flexibility,
        "seats_required": seats,
        "women_only": women_only,
    }


def find_matches(
    client: TestClient,
    **overrides: object,
) -> dict[str, object]:
    response = client.post(
        "/api/v1/rides/matches",
        json=match_payload(**overrides),
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_authenticated_passenger_receives_ranked_matches_with_explanations(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="driver@example.com",
        username="driver.one",
        full_name="Driver One",
        gender="woman",
    )
    perfect = create_ride(
        client,
        csrf_headers,
        origin=(PICKUP_LAT, PICKUP_LON),
        destination=(DESTINATION_LAT, DESTINATION_LON),
    )
    slight = create_ride(
        client,
        csrf_headers,
        origin=FAR_ORIGIN,
        destination=FAR_DESTINATION,
        departure_time=BASE_TIME + timedelta(minutes=10),
    )
    farther = create_ride(
        client,
        csrf_headers,
        origin=(12.9990, 77.6700),
        destination=(12.9550, 77.6550),
        departure_time=BASE_TIME + timedelta(minutes=20),
    )

    register_and_login(
        client,
        csrf_headers,
        email="passenger@example.com",
        username="passenger.one",
        full_name="Passenger One",
        gender="woman",
    )
    body = find_matches(client)

    assert body["total_matches"] == 3
    assert body["candidates_evaluated"] == 3
    scores = [match["compatibility_score"] for match in body["matches"]]
    assert scores == sorted(scores, reverse=True)
    assert body["matches"][0]["ride_id"] == perfect["id"]
    assert body["matches"][0]["compatibility_score"] == 100.0

    best = body["matches"][0]
    assert best["driver"] == {
        "id": best["driver"]["id"],
        "full_name": "Driver One",
        "username": "driver.one",
        "is_verified": False,
        "verification_status": "not_started",
    }
    assert "email" not in best["driver"]
    assert "phone" not in best["driver"]
    assert best["pickup_distance_km"] == 0.0
    assert best["destination_distance_km"] == 0.0
    assert best["departure_time_difference_minutes"] == 0.0
    assert best["available_seats"] == 3
    assert best["women_only"] is False
    assert best["route_compatibility_score"] > 0
    assert best["time_compatibility_score"] == 100.0
    assert best["proximity_score"] == 100.0
    assert best["preference_score"] == 100.0
    assert any("Pickup" in item for item in best["explanations"])
    assert any("Destination" in item for item in best["explanations"])
    assert any("seats are available" in item for item in best["explanations"])
    assert "actual road-route overlap" in best["route_estimation_note"]
    assert body["search"]["women_only_eligible"] is True

    assert slight["id"] in {match["ride_id"] for match in body["matches"]}
    assert farther["id"] in {match["ride_id"] for match in body["matches"]}


def test_unauthenticated_match_search_is_rejected(
    client: TestClient,
) -> None:
    response = client.post("/api/v1/rides/matches", json=match_payload())
    assert response.status_code == 401


def test_own_rides_are_excluded(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="driver@example.com",
        username="driver.one",
        full_name="Driver One",
        gender="woman",
    )
    driver_ride = create_ride(client, csrf_headers)

    register_and_login(
        client,
        csrf_headers,
        email="passenger@example.com",
        username="passenger.one",
        full_name="Passenger One",
        gender="woman",
    )
    own_ride = create_ride(client, csrf_headers)

    body = find_matches(client)
    ride_ids = {match["ride_id"] for match in body["matches"]}
    assert driver_ride["id"] in ride_ids
    assert own_ride["id"] not in ride_ids


def test_cancelled_rides_are_excluded(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="driver@example.com",
        username="driver.one",
        full_name="Driver One",
        gender="woman",
    )
    ride = create_ride(client, csrf_headers)
    cancelled = client.post(
        f"/api/v1/rides/{ride['id']}/cancel",
        headers=csrf_headers,
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    register_and_login(
        client,
        csrf_headers,
        email="passenger@example.com",
        username="passenger.one",
        full_name="Passenger One",
        gender="woman",
    )
    body = find_matches(client)
    assert body["matches"] == []
    assert body["total_matches"] == 0


def test_past_rides_are_excluded(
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
    driver = db_session.scalar(
        select(User).where(User.email == "driver@example.com")
    )
    assert driver is not None

    past_time = datetime.now(timezone.utc) - timedelta(minutes=30)
    past_ride = Ride(
        driver_id=driver.id,
        origin_name=PICKUP_NAME,
        origin_latitude=Decimal(str(NEAR_ORIGIN[0])),
        origin_longitude=Decimal(str(NEAR_ORIGIN[1])),
        destination_name=DESTINATION_NAME,
        destination_latitude=Decimal(str(NEAR_DESTINATION[0])),
        destination_longitude=Decimal(str(NEAR_DESTINATION[1])),
        departure_time=past_time,
        available_seats=3,
        price_per_seat=Decimal("0"),
        women_only=False,
        status=RideStatus.SCHEDULED,
    )
    db_session.add(past_ride)
    db_session.commit()

    register_and_login(
        client,
        csrf_headers,
        email="passenger@example.com",
        username="passenger.one",
        full_name="Passenger One",
        gender="woman",
    )
    body = find_matches(
        client,
        departure_time=datetime.now(timezone.utc) + timedelta(minutes=1),
        flexibility=60,
    )
    assert str(past_ride.id) not in {
        match["ride_id"] for match in body["matches"]
    }


def test_insufficient_seat_rides_are_excluded(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="driver@example.com",
        username="driver.one",
        full_name="Driver One",
        gender="woman",
    )
    create_ride(client, csrf_headers, available_seats=1)

    register_and_login(
        client,
        csrf_headers,
        email="passenger@example.com",
        username="passenger.one",
        full_name="Passenger One",
        gender="woman",
    )
    body = find_matches(client, seats=2)
    assert body["matches"] == []
    assert body["candidates_evaluated"] == 0


def test_out_of_window_rides_are_excluded(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="driver@example.com",
        username="driver.one",
        full_name="Driver One",
        gender="woman",
    )
    create_ride(
        client,
        csrf_headers,
        departure_time=BASE_TIME + timedelta(minutes=60),
    )

    register_and_login(
        client,
        csrf_headers,
        email="passenger@example.com",
        username="passenger.one",
        full_name="Passenger One",
        gender="woman",
    )
    body = find_matches(client, flexibility=30)
    assert body["matches"] == []
    assert body["candidates_evaluated"] == 0


def test_women_only_eligibility_and_preference_are_enforced(
    client: TestClient,
    csrf_headers: dict[str, str],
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
    open_ride = create_ride(client, csrf_headers, women_only=False)

    register_and_login(
        client,
        csrf_headers,
        email="eligible@example.com",
        username="eligible.one",
        full_name="Eligible One",
        gender="woman",
    )
    eligible_body = find_matches(client, women_only=True)
    assert eligible_body["total_matches"] == 1
    assert eligible_body["matches"][0]["ride_id"] == women_ride["id"]
    assert eligible_body["matches"][0]["women_only"] is True

    register_and_login(
        client,
        csrf_headers,
        email="ineligible@example.com",
        username="ineligible.one",
        full_name="Ineligible One",
        gender="man",
    )
    ineligible = client.post(
        "/api/v1/rides/matches",
        json=match_payload(),
    )
    assert ineligible.status_code == 403
    assert ineligible.json()["detail"] == WOMEN_ONLY_PLATFORM_MESSAGE

    forbidden = client.post(
        "/api/v1/rides/matches",
        json=match_payload(women_only=True),
    )
    assert forbidden.status_code == 403
    assert forbidden.json()["detail"] == WOMEN_ONLY_PLATFORM_MESSAGE

    register_and_login(
        client,
        csrf_headers,
        email="missing@example.com",
        username="missing.one",
        full_name="Missing One",
    )
    cleared = client.put(
        "/api/v1/users/me",
        json={"gender": None},
        headers=csrf_headers,
    )
    assert cleared.status_code == 200
    missing = client.post(
        "/api/v1/rides/matches",
        json=match_payload(),
    )
    assert missing.status_code == 403
    assert missing.json()["detail"] == WOMEN_ONLY_PLATFORM_MESSAGE


def test_women_only_ride_creation_does_not_bypass_eligibility(
    client: TestClient,
    csrf_headers: dict[str, str],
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
    forbidden_matches = client.post(
        "/api/v1/rides/matches",
        json=match_payload(),
    )
    assert forbidden_matches.status_code == 403
    assert forbidden_matches.json()["detail"] == WOMEN_ONLY_PLATFORM_MESSAGE

    forbidden_creation = client.post(
        "/api/v1/rides",
        json=ride_payload(women_only=True),
        headers=csrf_headers,
    )
    assert forbidden_creation.status_code == 403
    assert forbidden_creation.json()["detail"] == WOMEN_ONLY_PLATFORM_MESSAGE


def test_cancelled_and_rejected_requests_do_not_reduce_availability(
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
    ride = create_ride(client, csrf_headers, available_seats=2)

    passenger = register_and_login(
        client,
        csrf_headers,
        email="passenger@example.com",
        username="passenger.one",
        full_name="Passenger One",
        gender="woman",
    )
    passenger_id = uuid.UUID(str(passenger["id"]))
    ride_id = uuid.UUID(str(ride["id"]))

    db_session.add_all(
        [
            RideRequest(
                passenger_id=passenger_id,
                ride_id=ride_id,
                pickup_name=PICKUP_NAME,
                pickup_latitude=Decimal(str(PICKUP_LAT)),
                pickup_longitude=Decimal(str(PICKUP_LON)),
                dropoff_name=DESTINATION_NAME,
                dropoff_latitude=Decimal(str(DESTINATION_LAT)),
                dropoff_longitude=Decimal(str(DESTINATION_LON)),
                desired_departure_time=BASE_TIME,
                seats_requested=2,
                status=RideRequestStatus.REJECTED,
            ),
            RideRequest(
                passenger_id=passenger_id,
                ride_id=ride_id,
                pickup_name=PICKUP_NAME,
                pickup_latitude=Decimal(str(PICKUP_LAT)),
                pickup_longitude=Decimal(str(PICKUP_LON)),
                dropoff_name=DESTINATION_NAME,
                dropoff_latitude=Decimal(str(DESTINATION_LAT)),
                dropoff_longitude=Decimal(str(DESTINATION_LON)),
                desired_departure_time=BASE_TIME,
                seats_requested=2,
                status=RideRequestStatus.CANCELLED,
            ),
        ]
    )
    db_session.commit()

    body = find_matches(client, seats=2)
    assert body["total_matches"] == 1
    assert body["matches"][0]["ride_id"] == ride["id"]
    assert body["matches"][0]["available_seats"] == 2


def test_invalid_stored_coordinates_are_skipped_safely(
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
    driver = db_session.scalar(
        select(User).where(User.email == "driver@example.com")
    )
    assert driver is not None

    invalid_ride = Ride(
        driver_id=driver.id,
        origin_name=PICKUP_NAME,
        origin_latitude=Decimal("95"),
        origin_longitude=Decimal(str(NEAR_ORIGIN[1])),
        destination_name=DESTINATION_NAME,
        destination_latitude=Decimal(str(NEAR_DESTINATION[0])),
        destination_longitude=Decimal(str(NEAR_DESTINATION[1])),
        departure_time=BASE_TIME,
        available_seats=3,
        price_per_seat=Decimal("0"),
        women_only=False,
        status=RideStatus.SCHEDULED,
    )
    db_session.add(invalid_ride)
    db_session.commit()

    register_and_login(
        client,
        csrf_headers,
        email="passenger@example.com",
        username="passenger.one",
        full_name="Passenger One",
        gender="woman",
    )
    body = find_matches(client)
    assert body["matches"] == []
    assert body["candidates_evaluated"] == 1


def test_empty_result_is_handled_correctly(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="driver@example.com",
        username="driver.one",
        full_name="Driver One",
        gender="woman",
    )
    create_ride(client, csrf_headers)

    register_and_login(
        client,
        csrf_headers,
        email="passenger@example.com",
        username="passenger.one",
        full_name="Passenger One",
        gender="woman",
    )
    body = find_matches(client, pickup=DELHI_PICKUP, destination=DELHI_DESTINATION)
    assert body["matches"] == []
    assert body["total_matches"] == 0
    assert body["candidates_evaluated"] == 1


def test_match_request_validation(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="passenger@example.com",
        username="passenger.one",
        full_name="Passenger One",
        gender="woman",
    )

    invalid_latitude = match_payload()
    invalid_latitude["pickup_latitude"] = 91
    assert (
        client.post("/api/v1/rides/matches", json=invalid_latitude).status_code
        == 422
    )

    invalid_longitude = match_payload()
    invalid_longitude["destination_longitude"] = 181
    assert (
        client.post("/api/v1/rides/matches", json=invalid_longitude).status_code
        == 422
    )

    invalid_seats = match_payload()
    invalid_seats["seats_required"] = 0
    assert (
        client.post("/api/v1/rides/matches", json=invalid_seats).status_code
        == 422
    )

    invalid_flexibility = match_payload()
    invalid_flexibility["time_flexibility_minutes"] = (
        settings.MATCHING_MAX_TIME_FLEXIBILITY_MINUTES + 1
    )
    assert (
        client.post(
            "/api/v1/rides/matches",
            json=invalid_flexibility,
        ).status_code
        == 422
    )

    naive_departure = match_payload()
    naive_departure["desired_departure_time"] = "2030-01-01T08:00:00"
    assert (
        client.post("/api/v1/rides/matches", json=naive_departure).status_code
        == 422
    )

    missing_coordinate = match_payload()
    del missing_coordinate["pickup_latitude"]
    assert (
        client.post("/api/v1/rides/matches", json=missing_coordinate).status_code
        == 422
    )
