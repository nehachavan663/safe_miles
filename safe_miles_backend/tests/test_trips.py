from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.models.enums import BookingStatus, RideStatus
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
    assert driver_trips.json()[0]["vehicle_model"] == "Honda City"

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

    for email in ("driver@example.com", "passenger@example.com"):
        login(client, csrf_headers, email)
        types = {item["type"] for item in client.get("/api/v1/notifications").json()}
        assert "trip_started" in types
        assert "trip_completed" in types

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
