import uuid
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.ride import Ride
from tests.test_rides import login, ride_payload


def total_price_payload(**overrides: object) -> dict[str, object]:
    payload = ride_payload(**overrides)
    payload.pop("price_per_seat", None)
    payload.setdefault("total_price", 750.0)
    return payload


def test_create_ride_with_total_price_calculates_per_seat(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")

    response = client.post(
        "/api/v1/rides",
        json=total_price_payload(available_seats=3, total_price=100),
        headers=csrf_headers,
    )

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["total_price"] == "100.00"
    assert body["price_per_seat"] == "33.33"


def test_create_ride_with_legacy_price_per_seat_derives_total_price(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")

    response = client.post(
        "/api/v1/rides",
        json=ride_payload(available_seats=3, price_per_seat=250),
        headers=csrf_headers,
    )

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["price_per_seat"] == "250.00"
    assert body["total_price"] == "750.00"


def test_create_ride_requires_and_validates_pricing(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")

    missing = ride_payload()
    missing.pop("price_per_seat")
    assert client.post("/api/v1/rides", json=missing, headers=csrf_headers).status_code == 422

    inconsistent = ride_payload(
        available_seats=3,
        price_per_seat=250,
        total_price=700,
    )
    assert (
        client.post("/api/v1/rides", json=inconsistent, headers=csrf_headers).status_code
        == 422
    )

    too_large = total_price_payload(total_price=100000.01)
    assert (
        client.post("/api/v1/rides", json=too_large, headers=csrf_headers).status_code
        == 422
    )

    negative = total_price_payload(total_price=-1)
    assert (
        client.post("/api/v1/rides", json=negative, headers=csrf_headers).status_code
        == 422
    )


def test_update_total_price_and_capacity_recalculates_per_seat(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    created = client.post(
        "/api/v1/rides",
        json=total_price_payload(available_seats=2, total_price=500),
        headers=csrf_headers,
    )
    assert created.status_code == 201
    ride_id = created.json()["id"]

    updated_total = client.patch(
        f"/api/v1/rides/{ride_id}",
        json={"total_price": 100, "available_seats": 3},
        headers=csrf_headers,
    )
    assert updated_total.status_code == 200, updated_total.text
    assert updated_total.json()["total_price"] == "100.00"
    assert updated_total.json()["price_per_seat"] == "33.33"

    updated_seats = client.patch(
        f"/api/v1/rides/{ride_id}",
        json={"available_seats": 4},
        headers=csrf_headers,
    )
    assert updated_seats.status_code == 200, updated_seats.text
    assert updated_seats.json()["total_price"] == "100.00"
    assert updated_seats.json()["price_per_seat"] == "25.00"


def test_update_rejects_inconsistent_pricing(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    created = client.post(
        "/api/v1/rides",
        json=total_price_payload(available_seats=3),
        headers=csrf_headers,
    )
    assert created.status_code == 201
    ride_id = created.json()["id"]

    inconsistent = client.patch(
        f"/api/v1/rides/{ride_id}",
        json={"total_price": 900, "price_per_seat": 200},
        headers=csrf_headers,
    )
    assert inconsistent.status_code == 422

    stored = client.get(f"/api/v1/rides/{ride_id}")
    assert stored.json()["total_price"] == "750.00"
    assert stored.json()["price_per_seat"] == "250.00"


def test_historical_ride_without_total_price_is_preserved_until_edited(
    client: TestClient,
    csrf_headers: dict[str, str],
    registered_user: dict[str, object],
    db_session: Session,
) -> None:
    login(client, csrf_headers, "aarohi@example.com")
    created = client.post(
        "/api/v1/rides",
        json=ride_payload(available_seats=2, price_per_seat=250),
        headers=csrf_headers,
    )
    assert created.status_code == 201
    ride_id = created.json()["id"]

    ride = db_session.scalar(select(Ride).where(Ride.id == uuid.UUID(ride_id)))
    assert ride is not None
    ride.total_price = None
    ride.price_per_seat = Decimal("275.50")
    db_session.commit()

    historical = client.get(f"/api/v1/rides/{ride_id}")
    assert historical.status_code == 200
    assert historical.json()["price_per_seat"] == "275.50"
    assert historical.json()["total_price"] is None

    capacity_only = client.patch(
        f"/api/v1/rides/{ride_id}",
        json={"available_seats": 3},
        headers=csrf_headers,
    )
    assert capacity_only.status_code == 200
    assert capacity_only.json()["price_per_seat"] == "275.50"
    assert capacity_only.json()["total_price"] is None

    edited = client.patch(
        f"/api/v1/rides/{ride_id}",
        json={"total_price": 900, "available_seats": 4},
        headers=csrf_headers,
    )
    assert edited.status_code == 200, edited.text
    assert edited.json()["total_price"] == "900.00"
    assert edited.json()["price_per_seat"] == "225.00"
