import uuid
from datetime import datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.enums import RideStatus
from app.models.ride import Ride
from tests.test_rides import login, register, ride_payload

KENGERI = (12.9955, 77.4595)
RV_COLLEGE = (12.9180, 77.4980)
NEARBY_PICKUP = (12.9970, 77.4610)
NEARBY_DESTINATION = (12.9185, 77.4988)


def _departure_after(departure: str, minutes: int) -> str:
    moment = datetime.fromisoformat(departure) - timedelta(minutes=minutes)
    return moment.isoformat()


def _departure_before(departure: str, minutes: int) -> str:
    moment = datetime.fromisoformat(departure) + timedelta(minutes=minutes)
    return moment.isoformat()


def _nearby_params(departure: str) -> dict[str, object]:
    return {
        "pickup_latitude": NEARBY_PICKUP[0],
        "pickup_longitude": NEARBY_PICKUP[1],
        "destination_latitude": NEARBY_DESTINATION[0],
        "destination_longitude": NEARBY_DESTINATION[1],
        "departure_after": _departure_after(departure, 30),
        "departure_before": _departure_before(departure, 30),
        "min_available_seats": 1,
        "limit": 100,
    }


def _create_ride(
    client: TestClient,
    csrf_headers: dict[str, str],
    **overrides,
) -> dict[str, object]:
    response = client.post(
        "/api/v1/rides",
        json=ride_payload(
            origin_name="Kengeri, Bengaluru, Karnataka",
            origin_latitude=KENGERI[0],
            origin_longitude=KENGERI[1],
            destination_name=(
                "RV College of Arcitecture | RVCA, Banashankari 6th Stage - "
                "4th Block, Bangalore South, Karnataka"
            ),
            destination_latitude=RV_COLLEGE[0],
            destination_longitude=RV_COLLEGE[1],
            **overrides,
        ),
        headers=csrf_headers,
    )
    assert response.status_code == 201
    return response.json()


def _register_second_account(
    client: TestClient,
    csrf_headers: dict[str, str],
    email: str = "discovery.b@example.com",
    username: str = "discovery.b",
) -> None:
    register(
        client,
        csrf_headers,
        email=email,
        username=username,
        full_name="Discovery Account B",
    )
    login(client, csrf_headers, email)


def test_global_discovery_uses_coordinates_when_place_labels_differ(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    created = _create_ride(client, csrf_headers, women_only=False)
    ride_id = created["id"]

    _register_second_account(client, csrf_headers)

    text_only = client.get(
        "/api/v1/rides/all",
        params={
            "origin": "Kengeri Main Road",
            "destination": "RV College of Architecture",
        },
    )
    assert text_only.status_code == 200
    assert ride_id not in [item["id"] for item in text_only.json()["items"]]

    nearby = client.get(
        "/api/v1/rides/all",
        params=_nearby_params(str(created["departure_time"])),
    )
    assert nearby.status_code == 200
    items = nearby.json()["items"]
    assert [item["id"] for item in items] == [ride_id]
    assert items[0]["pickup_distance_km"] is not None
    assert items[0]["destination_distance_km"] is not None
    assert items[0]["pickup_distance_km"] < 1

    unrelated = client.get(
        "/api/v1/rides/all",
        params={
            **_nearby_params(str(created["departure_time"])),
            "pickup_latitude": 28.6139,
            "pickup_longitude": 77.2090,
            "destination_latitude": 28.6200,
            "destination_longitude": 77.2150,
        },
    )
    assert unrelated.status_code == 200
    assert unrelated.json()["items"] == []


def test_global_discovery_works_for_any_gender(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
    db_session: Session,
) -> None:
    login(client, csrf_headers, "aarohi@example.com")

    available = _create_ride(client, csrf_headers, women_only=False)
    full = _create_ride(client, csrf_headers, women_only=False, available_seats=1)
    women_only = _create_ride(client, csrf_headers, women_only=True)
    cancelled = _create_ride(client, csrf_headers, women_only=False)
    completed = _create_ride(client, csrf_headers, women_only=False)

    assert (
        client.post(f"/api/v1/rides/{cancelled['id']}/cancel", headers=csrf_headers).status_code
        == 200
    )

    stored = db_session.get(Ride, uuid.UUID(str(completed["id"])))
    assert stored is not None
    stored.status = RideStatus.COMPLETED
    db_session.commit()

    _register_second_account(client, csrf_headers)
    updated = client.put(
        "/api/v1/users/me",
        json={"gender": "man"},
        headers=csrf_headers,
    )
    assert updated.status_code == 200

    response = client.get(
        "/api/v1/rides/all",
        params={
            **_nearby_params(str(available["departure_time"])),
            "min_available_seats": 2,
        },
    )
    assert response.status_code == 200, response.text
    discovered = {item["id"] for item in response.json()["items"]}
    assert discovered == {available["id"], women_only["id"]}
    assert full["id"] not in discovered
    assert cancelled["id"] not in discovered
    assert completed["id"] not in discovered


def test_global_discovery_pagination_reports_full_total(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    created = [_create_ride(client, csrf_headers, women_only=False) for _ in range(3)]

    _register_second_account(client, csrf_headers)

    params = _nearby_params(str(created[0]["departure_time"]))
    first_page = client.get("/api/v1/rides/all", params={**params, "limit": 2})
    second_page = client.get("/api/v1/rides/all", params={**params, "limit": 2, "offset": 2})

    assert first_page.status_code == 200
    assert second_page.status_code == 200
    assert first_page.json()["total"] == 3
    assert second_page.json()["total"] == 3
    assert len(first_page.json()["items"]) == 2
    assert len(second_page.json()["items"]) == 1

    ids = {item["id"] for item in first_page.json()["items"] + second_page.json()["items"]}
    assert ids == {ride["id"] for ride in created}


def test_current_user_endpoint_still_excludes_own_ride(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    created = _create_ride(client, csrf_headers, women_only=False)

    own_global = client.get("/api/v1/rides/all")
    own_bookable = client.get("/api/v1/rides")

    assert created["id"] in [item["id"] for item in own_global.json()["items"]]
    assert created["id"] not in [item["id"] for item in own_bookable.json()["items"]]
