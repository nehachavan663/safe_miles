import math
import uuid
from datetime import date, datetime, time, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.algorithms.geo import haversine_km
from app.algorithms.route_matching import evaluate_route_compatibility
from app.core.config import settings
from app.models.booking import Booking
from app.models.enums import BookingStatus, RideRequestStatus, RideStatus
from app.models.ride import Ride
from app.models.ride_request import RideRequest
from app.models.user import User
from app.schemas.ride import RideCreate, RideUpdate
from app.services.matching_service import (
    WomenOnlyEligibilityError,
    is_women_only_eligible,
)
from app.services.notification_service import notify_many
from app.services.seat_service import committed_seat_total


class RideServiceError(Exception):
    """Base class for expected ride failures."""


class RideNotFoundError(RideServiceError):
    pass


class RideForbiddenError(RideServiceError):
    pass


class InvalidRideStateError(RideServiceError):
    pass


class RideProtectedError(RideServiceError):
    pass


class InvalidRideSearchError(RideServiceError):
    pass


def _ride_query():
    return select(Ride).options(joinedload(Ride.driver))


def _ensure_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _validate_radius(value: float | None, fallback: float) -> float:
    radius = fallback if value is None else value
    if not math.isfinite(radius) or radius <= 0:
        raise InvalidRideSearchError("Search radius must be positive.")
    return radius


def _coordinate_bounds(
    latitude: float,
    longitude: float,
    radius_km: float,
) -> tuple[float, float, float, float]:
    latitude_delta = min(90.0, radius_km / 111.0)
    cosine = max(abs(math.cos(math.radians(latitude))), 0.01)
    longitude_delta = min(180.0, radius_km / (111.0 * cosine))
    return (
        max(-90.0, latitude - latitude_delta),
        min(90.0, latitude + latitude_delta),
        max(-180.0, longitude - longitude_delta),
        min(180.0, longitude + longitude_delta),
    )


def get_ride(
    db: Session, ride_id: uuid.UUID, viewer: User | None = None
) -> Ride:
    ride = db.scalar(_ride_query().where(Ride.id == ride_id))
    if ride is None:
        raise RideNotFoundError
    if (
        viewer is not None
        and ride.women_only
        and not is_women_only_eligible(viewer)
    ):
        raise RideNotFoundError
    return ride


def create_ride(db: Session, driver: User, payload: RideCreate) -> Ride:
    if payload.women_only and not is_women_only_eligible(driver):
        raise WomenOnlyEligibilityError
    ride = Ride(
        driver_id=driver.id,
        origin_name=payload.origin_name,
        origin_latitude=payload.origin_latitude,
        origin_longitude=payload.origin_longitude,
        destination_name=payload.destination_name,
        destination_latitude=payload.destination_latitude,
        destination_longitude=payload.destination_longitude,
        departure_time=payload.departure_time,
        available_seats=payload.available_seats,
        capacity_seats=payload.available_seats,
        price_per_seat=payload.price_per_seat,
        vehicle_make=payload.vehicle_make,
        vehicle_type=payload.vehicle_type,
        vehicle_plate=payload.vehicle_plate,
        women_only=payload.women_only,
        status=RideStatus.SCHEDULED,
    )
    db.add(ride)
    db.commit()
    db.refresh(ride)
    return get_ride(db, ride.id)


def _ride_filter_query(
    *,
    exclude_driver_id: uuid.UUID | None,
    origin: str | None,
    destination: str | None,
    departure_date: date | None,
    departure_after: datetime | None,
    departure_before: datetime | None,
    women_only: bool | None,
    min_available_seats: int,
    viewer: User | None,
    pickup_latitude: float | None,
    pickup_longitude: float | None,
    destination_latitude: float | None,
    destination_longitude: float | None,
    pickup_radius_km: float,
    destination_radius_km: float,
):
    query = select(Ride).where(
        Ride.status == RideStatus.SCHEDULED,
        Ride.departure_time > datetime.now(timezone.utc),
        Ride.available_seats >= min_available_seats,
    )

    if exclude_driver_id is not None:
        query = query.where(Ride.driver_id != exclude_driver_id)
    if origin and pickup_latitude is None:
        query = query.where(Ride.origin_name.ilike(f"%{origin.strip()}%"))
    if destination and destination_latitude is None:
        query = query.where(
            Ride.destination_name.ilike(f"%{destination.strip()}%")
        )
    if women_only is not None:
        query = query.where(Ride.women_only.is_(women_only))
    if viewer is not None and not is_women_only_eligible(viewer):
        query = query.where(Ride.women_only.is_(False))
    if departure_date is not None:
        start = datetime.combine(
            departure_date, time.min, tzinfo=timezone.utc
        )
        end = datetime.combine(
            departure_date, time.max, tzinfo=timezone.utc
        )
        query = query.where(
            Ride.departure_time >= start, Ride.departure_time <= end
        )
    if departure_after is not None:
        query = query.where(Ride.departure_time >= _ensure_utc(departure_after))
    if departure_before is not None:
        query = query.where(Ride.departure_time <= _ensure_utc(departure_before))

    if pickup_latitude is not None and pickup_longitude is not None:
        min_lat, max_lat, min_lon, max_lon = _coordinate_bounds(
            pickup_latitude, pickup_longitude, pickup_radius_km
        )
        query = query.where(
            Ride.origin_latitude >= min_lat,
            Ride.origin_latitude <= max_lat,
            Ride.origin_longitude >= min_lon,
            Ride.origin_longitude <= max_lon,
        )
    if destination_latitude is not None and destination_longitude is not None:
        min_lat, max_lat, min_lon, max_lon = _coordinate_bounds(
            destination_latitude, destination_longitude, destination_radius_km
        )
        query = query.where(
            Ride.destination_latitude >= min_lat,
            Ride.destination_latitude <= max_lat,
            Ride.destination_longitude >= min_lon,
            Ride.destination_longitude <= max_lon,
        )

    return query


def list_rides_page(
    db: Session,
    *,
    exclude_driver_id: uuid.UUID | None = None,
    origin: str | None = None,
    destination: str | None = None,
    departure_date: date | None = None,
    departure_after: datetime | None = None,
    departure_before: datetime | None = None,
    women_only: bool | None = None,
    min_available_seats: int = 1,
    viewer: User | None = None,
    pickup_latitude: float | None = None,
    pickup_longitude: float | None = None,
    destination_latitude: float | None = None,
    destination_longitude: float | None = None,
    pickup_radius_km: float | None = None,
    destination_radius_km: float | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[Ride], int]:
    has_pickup_latitude = pickup_latitude is not None
    has_pickup_longitude = pickup_longitude is not None
    has_destination_latitude = destination_latitude is not None
    has_destination_longitude = destination_longitude is not None

    if has_pickup_latitude != has_pickup_longitude:
        raise InvalidRideSearchError(
            "Pickup latitude and longitude must be provided together."
        )
    if has_destination_latitude != has_destination_longitude:
        raise InvalidRideSearchError(
            "Destination latitude and longitude must be provided together."
        )

    pickup_radius = _validate_radius(
        pickup_radius_km, settings.MATCHING_NEARBY_PICKUP_MAX_KM
    )
    destination_radius = _validate_radius(
        destination_radius_km, settings.MATCHING_NEARBY_DESTINATION_MAX_KM
    )

    query = _ride_filter_query(
        exclude_driver_id=exclude_driver_id,
        origin=origin,
        destination=destination,
        departure_date=departure_date,
        departure_after=departure_after,
        departure_before=departure_before,
        women_only=women_only,
        min_available_seats=min_available_seats,
        viewer=viewer,
        pickup_latitude=pickup_latitude,
        pickup_longitude=pickup_longitude,
        destination_latitude=destination_latitude,
        destination_longitude=destination_longitude,
        pickup_radius_km=pickup_radius,
        destination_radius_km=destination_radius,
    )

    has_coordinates = (
        has_pickup_latitude
        and has_pickup_longitude
        and has_destination_latitude
        and has_destination_longitude
    )

    if not has_coordinates:
        total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
        items_query = (
            query.options(joinedload(Ride.driver))
            .order_by(Ride.departure_time.asc(), Ride.id.asc())
            .limit(limit)
            .offset(offset)
        )
        return list(db.scalars(items_query).all()), int(total)

    candidates = db.scalars(
        query.options(joinedload(Ride.driver)).order_by(
            Ride.departure_time.asc(), Ride.id.asc()
        )
    ).all()
    filtered: list[Ride] = []

    for ride in candidates:
        pickup_distance = haversine_km(
            pickup_latitude,
            pickup_longitude,
            ride.origin_latitude,
            ride.origin_longitude,
        )
        destination_distance = haversine_km(
            destination_latitude,
            destination_longitude,
            ride.destination_latitude,
            ride.destination_longitude,
        )
        if pickup_distance > pickup_radius:
            continue
        if destination_distance > destination_radius:
            continue

        route_compatibility = evaluate_route_compatibility(
            pickup_latitude,
            pickup_longitude,
            destination_latitude,
            destination_longitude,
            ride.origin_latitude,
            ride.origin_longitude,
            ride.destination_latitude,
            ride.destination_longitude,
        )
        if not route_compatibility.direction_compatible:
            continue

        ride.pickup_distance_km = round(pickup_distance, 3)
        ride.destination_distance_km = round(destination_distance, 3)
        filtered.append(ride)

    filtered.sort(
        key=lambda item: (
            item.pickup_distance_km,
            item.departure_time,
            str(item.id),
        )
    )
    return filtered[offset : offset + limit], len(filtered)


def list_rides(
    db: Session,
    *,
    exclude_driver_id: uuid.UUID | None = None,
    origin: str | None = None,
    destination: str | None = None,
    departure_date: date | None = None,
    departure_after: datetime | None = None,
    departure_before: datetime | None = None,
    women_only: bool | None = None,
    min_available_seats: int = 1,
    viewer: User | None = None,
    pickup_latitude: float | None = None,
    pickup_longitude: float | None = None,
    destination_latitude: float | None = None,
    destination_longitude: float | None = None,
    pickup_radius_km: float | None = None,
    destination_radius_km: float | None = None,
    limit: int = 50,
    offset: int = 0,
) -> list[Ride]:
    items, _ = list_rides_page(
        db,
        exclude_driver_id=exclude_driver_id,
        origin=origin,
        destination=destination,
        departure_date=departure_date,
        departure_after=departure_after,
        departure_before=departure_before,
        women_only=women_only,
        min_available_seats=min_available_seats,
        viewer=viewer,
        pickup_latitude=pickup_latitude,
        pickup_longitude=pickup_longitude,
        destination_latitude=destination_latitude,
        destination_longitude=destination_longitude,
        pickup_radius_km=pickup_radius_km,
        destination_radius_km=destination_radius_km,
        limit=limit,
        offset=offset,
    )
    return items


def list_driver_rides(
    db: Session, driver_id: uuid.UUID, limit: int = 50
) -> list[Ride]:
    query = (
        _ride_query()
        .where(
            Ride.driver_id == driver_id,
            Ride.hidden_from_owner_at.is_(None),
        )
        .order_by(Ride.departure_time.desc())
        .limit(limit)
    )
    return list(db.scalars(query).all())


def update_ride(
    db: Session, ride: Ride, driver: User, payload: RideUpdate
) -> Ride:
    locked = db.scalar(
        select(Ride).where(Ride.id == ride.id).with_for_update(of=Ride)
    )
    if locked is None:
        raise RideNotFoundError
    if locked.driver_id != driver.id:
        raise RideForbiddenError
    if locked.status != RideStatus.SCHEDULED:
        raise InvalidRideStateError("Only scheduled rides can be updated.")

    changes = payload.model_dump(exclude_unset=True)
    women_only = changes.get("women_only", locked.women_only)
    if women_only and not is_women_only_eligible(driver):
        raise WomenOnlyEligibilityError
    proposed_capacity = changes.get("available_seats", locked.capacity_seats)
    if proposed_capacity < 1:
        raise InvalidRideStateError("A ride must offer at least one seat.")

    committed_seats = committed_seat_total(db, locked.id)
    if proposed_capacity < committed_seats:
        raise InvalidRideStateError(
            "Total seats cannot be lower than the seats already booked."
        )

    if women_only:
        passengers = db.scalars(
            select(User)
            .join(Booking, Booking.passenger_id == User.id)
            .where(
                Booking.ride_id == locked.id,
                Booking.status.in_(
                    [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]
                ),
            )
        ).all()
        if any(not is_women_only_eligible(passenger) for passenger in passengers):
            raise InvalidRideStateError(
                "A confirmed passenger does not meet women-only ride eligibility."
            )

    for field, value in changes.items():
        if field == "available_seats":
            locked.capacity_seats = value
            continue
        setattr(locked, field, value)
    locked.available_seats = max(locked.capacity_seats - committed_seats, 0)

    db.commit()
    db.refresh(locked)
    return get_ride(db, locked.id)


def _ensure_ride_has_no_protected_relationships(
    db: Session, ride: Ride
) -> None:
    protected_booking = db.scalar(
        select(Booking.id)
        .where(
            Booking.ride_id == ride.id,
            Booking.status != BookingStatus.CANCELLED,
        )
        .limit(1)
    )
    protected_request = db.scalar(
        select(RideRequest.id)
        .where(
            RideRequest.ride_id == ride.id,
            RideRequest.status == RideRequestStatus.APPROVED,
        )
        .limit(1)
    )
    if protected_booking is not None or protected_request is not None:
        raise RideProtectedError


def _notify_ride_cancelled(db: Session, ride: Ride) -> None:
    passenger_ids = db.scalars(
        select(RideRequest.passenger_id).where(
            RideRequest.ride_id == ride.id,
            RideRequest.status.in_(
                [RideRequestStatus.PENDING, RideRequestStatus.APPROVED]
            ),
        )
    ).all()
    notify_many(
        db,
        [ride.driver_id, *passenger_ids],
        "ride_cancelled",
        "Ride cancelled",
        f"The ride from {ride.origin_name} to {ride.destination_name} was cancelled.",
        str(ride.id),
    )


def cancel_ride(db: Session, ride: Ride, driver: User) -> Ride:
    locked = db.scalar(
        select(Ride).where(Ride.id == ride.id).with_for_update(of=Ride)
    )
    if locked is None:
        raise RideNotFoundError
    if locked.driver_id != driver.id:
        raise RideForbiddenError
    if locked.status != RideStatus.SCHEDULED:
        raise InvalidRideStateError("Only scheduled rides can be cancelled.")

    # 1. Collect all affected passenger IDs from active requests and confirmed bookings
    affected_requests = list(
        db.scalars(
            select(RideRequest).where(
                RideRequest.ride_id == locked.id,
                RideRequest.status.in_(
                    [RideRequestStatus.PENDING, RideRequestStatus.APPROVED]
                ),
            )
        ).all()
    )
    affected_bookings = list(
        db.scalars(
            select(Booking).where(
                Booking.ride_id == locked.id,
                Booking.status == BookingStatus.CONFIRMED,
            )
        ).all()
    )

    passenger_ids = {req.passenger_id for req in affected_requests}
    passenger_ids.update(b.passenger_id for b in affected_bookings)

    # 2. Transition active bookings to CANCELLED
    for b in affected_bookings:
        b.status = BookingStatus.CANCELLED

    # 3. Transition active ride requests to CANCELLED
    for req in affected_requests:
        req.status = RideRequestStatus.CANCELLED

    # 4. Cancel the ride itself and restore available seats
    locked.status = RideStatus.CANCELLED
    locked.available_seats = locked.capacity_seats

    # 5. Notify driver and all affected passengers
    all_recipients = [locked.driver_id, *passenger_ids]
    notify_many(
        db,
        all_recipients,
        "ride_cancelled",
        "Ride cancelled",
        f"The ride from {locked.origin_name} to {locked.destination_name} was cancelled by the driver.",
        str(locked.id),
    )

    db.commit()
    db.refresh(locked)
    return get_ride(db, locked.id)


def delete_ride(db: Session, ride: Ride, driver: User) -> Ride:
    locked = db.scalar(
        select(Ride).where(Ride.id == ride.id).with_for_update(of=Ride)
    )
    if locked is None:
        raise RideNotFoundError
    if locked.driver_id != driver.id:
        raise RideForbiddenError
    if locked.status == RideStatus.CANCELLED:
        return locked
    if locked.status != RideStatus.SCHEDULED:
        raise InvalidRideStateError("Only scheduled rides can be removed.")

    _ensure_ride_has_no_protected_relationships(db, locked)

    locked.status = RideStatus.CANCELLED
    _notify_ride_cancelled(db, locked)
    db.commit()
    db.refresh(locked)
    return get_ride(db, locked.id)


def hide_ride_from_owner(db: Session, ride: Ride, driver: User) -> Ride:
    if ride.driver_id != driver.id:
        raise RideForbiddenError
    if ride.status != RideStatus.CANCELLED:
        raise InvalidRideStateError
    if ride.hidden_from_owner_at is None:
        ride.hidden_from_owner_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(ride)
    return get_ride(db, ride.id)
