import uuid
from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.enums import RideStatus
from app.models.ride import Ride
from tests.test_matching_api import (
    BASE_TIME,
    DELHI_DESTINATION,
    DELHI_PICKUP,
    create_ride,
    find_matches,
    login,
    match_payload,
    register_and_login,
    ride_payload,
)


def test_publish_requires_csrf_and_ignores_supplied_driver_id(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    payload = ride_payload()
    payload["driver_id"] = str(uuid.uuid4())

    unauthenticated = client.post("/api/v1/rides", json=payload)
    assert unauthenticated.status_code == 403

    created = client.post("/api/v1/rides", json=payload, headers=csrf_headers)
    assert created.status_code == 201
    assert created.json()["driver"]["id"] == registered_user["id"]


def test_publish_then_search_end_to_end(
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
    published = create_ride(client, csrf_headers, available_seats=3)
    ride_id = uuid.UUID(published["id"])

    stored = db_session.get(Ride, ride_id)
    assert stored is not None
    assert stored.status == RideStatus.SCHEDULED

    register_and_login(
        client,
        csrf_headers,
        email="passenger@example.com",
        username="passenger.one",
        full_name="Passenger One",
        gender="woman",
    )

    matches = find_matches(client)
    assert [item["ride_id"] for item in matches["matches"]] == [str(ride_id)]

    no_geographic_match = find_matches(
        client,
        pickup=DELHI_PICKUP,
        destination=DELHI_DESTINATION,
    )
    assert no_geographic_match["matches"] == []

    narrow_window = find_matches(
        client,
        departure_time=BASE_TIME + timedelta(minutes=20),
        flexibility=10,
    )
    assert narrow_window["matches"] == []

    wider_window = find_matches(
        client,
        departure_time=BASE_TIME + timedelta(minutes=20),
        flexibility=30,
    )
    assert str(ride_id) in {item["ride_id"] for item in wider_window["matches"]}

    too_many_seats = find_matches(client, seats=4)
    assert too_many_seats["matches"] == []

    own_ride = create_ride(client, csrf_headers)
    after_own_ride = find_matches(client)
    assert str(ride_id) in {item["ride_id"] for item in after_own_ride["matches"]}
    assert own_ride["id"] not in {item["ride_id"] for item in after_own_ride["matches"]}

    original = client.get(f"/api/v1/rides/{ride_id}")
    assert original.status_code == 200
    assert original.json()["status"] == "scheduled"
    assert original.json()["available_seats"] == 3


def test_any_passenger_can_match_women_only_rides_and_non_scheduled_rides_are_excluded(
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
    open_ride = create_ride(client, csrf_headers, women_only=False)
    women_ride = create_ride(client, csrf_headers, women_only=True)
    completed_ride = create_ride(client, csrf_headers)
    completed = db_session.get(Ride, uuid.UUID(completed_ride["id"]))
    assert completed is not None
    completed.status = RideStatus.COMPLETED
    db_session.commit()

    register_and_login(
        client,
        csrf_headers,
        email="passenger@example.com",
        username="passenger.one",
        full_name="Passenger One",
        gender="man",
    )
    women_only_response = client.post(
        "/api/v1/rides/matches",
        json={**match_payload(), "women_only": True},
    )
    assert women_only_response.status_code == 200, women_only_response.text
    assert [item["ride_id"] for item in women_only_response.json()["matches"]] == [women_ride["id"]]

    all_response = client.post(
        "/api/v1/rides/matches",
        json=match_payload(),
    )
    assert all_response.status_code == 200, all_response.text
    matched_ids = {item["ride_id"] for item in all_response.json()["matches"]}
    assert matched_ids == {open_ride["id"], women_ride["id"]}
    assert completed_ride["id"] not in matched_ids

    listing = client.get("/api/v1/rides/all")
    assert listing.status_code == 200
    assert women_ride["id"] in {item["id"] for item in listing.json()["items"]}
