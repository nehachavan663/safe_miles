import uuid
from datetime import date, datetime, time, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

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


def _ride_query():
    return select(Ride).options(joinedload(Ride.driver))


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
        price_per_seat=payload.price_per_seat,
        vehicle_model=payload.vehicle_model,
        vehicle_plate=payload.vehicle_plate,
        women_only=payload.women_only,
        status=RideStatus.SCHEDULED,
    )
    db.add(ride)
    db.commit()
    db.refresh(ride)
    return get_ride(db, ride.id)


def list_rides(
    db: Session,
    *,
    exclude_driver_id: uuid.UUID | None = None,
    origin: str | None = None,
    destination: str | None = None,
    departure_date: date | None = None,
    women_only: bool | None = None,
    viewer: User | None = None,
    limit: int = 50,
) -> list[Ride]:
    query = _ride_query().where(
        Ride.status == RideStatus.SCHEDULED,
        Ride.departure_time > datetime.now(timezone.utc),
    )

    if exclude_driver_id is not None:
        query = query.where(Ride.driver_id != exclude_driver_id)
    if origin:
        query = query.where(Ride.origin_name.ilike(f"%{origin.strip()}%"))
    if destination:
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

    query = query.order_by(Ride.departure_time.asc()).limit(limit)
    return list(db.scalars(query).all())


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
    if ride.driver_id != driver.id:
        raise RideForbiddenError
    if ride.status != RideStatus.SCHEDULED:
        raise InvalidRideStateError

    changes = payload.model_dump(exclude_unset=True)
    if changes.get("women_only") and not is_women_only_eligible(driver):
        raise WomenOnlyEligibilityError
    proposed_seats = changes.get("available_seats", ride.available_seats)
    if proposed_seats < 1:
        raise InvalidRideStateError("A ride must offer at least one seat.")

    confirmed_seats = db.scalar(
        select(func.coalesce(func.sum(Booking.seats_booked), 0)).where(
            Booking.ride_id == ride.id,
            Booking.status == BookingStatus.CONFIRMED,
        )
    )
    if proposed_seats < (confirmed_seats or 0):
        raise InvalidRideStateError(
            "Available seats cannot be lower than the seats already booked."
        )

    for field, value in changes.items():
        setattr(ride, field, value)

    db.commit()
    db.refresh(ride)
    return get_ride(db, ride.id)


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


def cancel_ride(db: Session, ride: Ride, driver: User) -> Ride:
    if ride.driver_id != driver.id:
        raise RideForbiddenError
    if ride.status != RideStatus.SCHEDULED:
        raise InvalidRideStateError

    _ensure_ride_has_no_protected_relationships(db, ride)

    ride.status = RideStatus.CANCELLED
    db.commit()
    db.refresh(ride)
    return get_ride(db, ride.id)


def delete_ride(db: Session, ride: Ride, driver: User) -> Ride:
    if ride.driver_id != driver.id:
        raise RideForbiddenError
    if ride.status == RideStatus.CANCELLED:
        return ride
    if ride.status != RideStatus.SCHEDULED:
        raise InvalidRideStateError

    _ensure_ride_has_no_protected_relationships(db, ride)

    ride.status = RideStatus.CANCELLED
    db.commit()
    db.refresh(ride)
    return get_ride(db, ride.id)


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
