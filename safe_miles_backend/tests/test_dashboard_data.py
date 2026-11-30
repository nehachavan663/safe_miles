from fastapi.testclient import TestClient

from tests.test_matching_api import login, register_and_login
from tests.test_rides import ride_payload
from tests.test_trips import setup_trip


def test_new_user_dashboard_sources_are_empty(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="dashboard.new@example.com",
        username="dashboard.new",
        full_name="Dashboard New User",
    )

    for path in (
        "/api/v1/trips",
        "/api/v1/rides/bookings/mine",
        "/api/v1/rides/join-requests/incoming",
        "/api/v1/notifications",
    ):
        response = client.get(path)
        assert response.status_code == 200, response.text
        assert response.json() == []

    rides = client.get("/api/v1/rides/mine")
    assert rides.status_code == 200, rides.text
    assert rides.json() == {"items": [], "total": 0}


def test_dashboard_sources_separate_driver_and_passenger_activity(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="dashboard.driver@example.com",
        username="dashboard.driver",
        full_name="Dashboard Driver",
    )
    other_ride = client.post(
        "/api/v1/rides", json=ride_payload(), headers=csrf_headers
    )
    assert other_ride.status_code == 201, other_ride.text

    register_and_login(
        client,
        csrf_headers,
        email="dashboard.both@example.com",
        username="dashboard.both",
        full_name="Dashboard Both Roles",
    )
    own_ride = client.post(
        "/api/v1/rides",
        json=ride_payload(
            origin_name="Jayanagar, Bengaluru",
            destination_name="Whitefield, Bengaluru",
        ),
        headers=csrf_headers,
    )
    assert own_ride.status_code == 201, own_ride.text
    request_to_other = client.post(
        "/api/v1/rides/join-requests",
        json={"ride_id": other_ride.json()["id"], "seats_requested": 1},
        headers=csrf_headers,
    )
    assert request_to_other.status_code == 201, request_to_other.text

    register_and_login(
        client,
        csrf_headers,
        email="dashboard.requestor@example.com",
        username="dashboard.requestor",
        full_name="Dashboard Requestor",
    )
    request_to_own = client.post(
        "/api/v1/rides/join-requests",
        json={"ride_id": own_ride.json()["id"], "seats_requested": 1},
        headers=csrf_headers,
    )
    assert request_to_own.status_code == 201, request_to_own.text

    login(client, csrf_headers, "dashboard.driver@example.com")
    approval = client.post(
        f"/api/v1/rides/join-requests/{request_to_other.json()['id']}/approve",
        headers=csrf_headers,
    )
    assert approval.status_code == 200, approval.text

    login(client, csrf_headers, "dashboard.both@example.com")
    approval = client.post(
        f"/api/v1/rides/join-requests/{request_to_own.json()['id']}/approve",
        headers=csrf_headers,
    )
    assert approval.status_code == 200, approval.text

    offered = client.get("/api/v1/rides/mine").json()
    assert [item["id"] for item in offered["items"]] == [own_ride.json()["id"]]

    bookings = client.get("/api/v1/rides/bookings/mine").json()
    passenger_bookings = [
        item for item in bookings if item["passenger"]["username"] == "dashboard.both"
    ]
    assert [item["ride"]["id"] for item in passenger_bookings] == [
        other_ride.json()["id"]
    ]

    trips = client.get("/api/v1/trips").json()
    assert {trip["id"] for trip in trips} == {
        other_ride.json()["id"],
        own_ride.json()["id"],
    }
    assert {trip["viewer_role"] for trip in trips} == {"driver", "passenger"}

    incoming = client.get("/api/v1/rides/join-requests/incoming").json()
    assert [item["status"] for item in incoming] == ["approved"]


def test_pending_request_data_allows_cancelled_rides_to_be_excluded(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    register_and_login(
        client,
        csrf_headers,
        email="dashboard.pending.driver@example.com",
        username="dashboard.pending.driver",
        full_name="Dashboard Pending Driver",
    )
    ride = client.post(
        "/api/v1/rides", json=ride_payload(), headers=csrf_headers
    )
    assert ride.status_code == 201, ride.text
    ride_id = ride.json()["id"]

    register_and_login(
        client,
        csrf_headers,
        email="dashboard.pending.passenger@example.com",
        username="dashboard.pending.passenger",
        full_name="Dashboard Pending Passenger",
    )
    request = client.post(
        "/api/v1/rides/join-requests",
        json={"ride_id": ride_id, "seats_requested": 1},
        headers=csrf_headers,
    )
    assert request.status_code == 201, request.text

    login(client, csrf_headers, "dashboard.pending.driver@example.com")
    incoming = client.get("/api/v1/rides/join-requests/incoming").json()
    assert len(incoming) == 1
    assert incoming[0]["status"] == "pending"
    assert incoming[0]["ride"]["status"] == "scheduled"

    cancelled = client.post(
        f"/api/v1/rides/{ride_id}/cancel", headers=csrf_headers
    )
    assert cancelled.status_code == 200, cancelled.text
    incoming = client.get("/api/v1/rides/join-requests/incoming").json()
    assert len(incoming) == 1
    assert incoming[0]["status"] == "cancelled"
    assert incoming[0]["ride"]["status"] == "cancelled"


def test_trip_lifecycle_is_visible_in_dashboard_trip_source(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    ride = setup_trip(client, csrf_headers)
    login(client, csrf_headers, "driver@example.com")

    scheduled = client.get("/api/v1/trips").json()
    assert [trip["status"] for trip in scheduled] == ["scheduled"]

    started = client.post(
        f"/api/v1/trips/{ride['id']}/start", headers=csrf_headers
    )
    assert started.status_code == 200, started.text
    ongoing = client.get("/api/v1/trips").json()
    assert [trip["status"] for trip in ongoing] == ["in_progress"]
    assert all(trip["started_at"] is not None for trip in ongoing)

    completed = client.post(
        f"/api/v1/trips/{ride['id']}/complete", headers=csrf_headers
    )
    assert completed.status_code == 200, completed.text
    finished = client.get("/api/v1/trips").json()
    assert [trip["status"] for trip in finished] == ["completed"]
    assert all(trip["completed_at"] is not None for trip in finished)


def test_unrelated_user_cannot_read_dashboard_sources(
    client: TestClient,
    csrf_headers: dict[str, str],
) -> None:
    ride = setup_trip(client, csrf_headers)

    register_and_login(
        client,
        csrf_headers,
        email="dashboard.outsider@example.com",
        username="dashboard.outsider",
        full_name="Dashboard Outsider",
    )

    for path in (
        "/api/v1/trips",
        "/api/v1/rides/bookings/mine",
        "/api/v1/rides/join-requests/incoming",
        "/api/v1/notifications",
    ):
        response = client.get(path)
        assert response.status_code == 200, response.text
        assert response.json() == []

    rides = client.get("/api/v1/rides/mine").json()
    assert rides == {"items": [], "total": 0}
    assert client.get(f"/api/v1/trips/{ride['id']}").status_code == 404
