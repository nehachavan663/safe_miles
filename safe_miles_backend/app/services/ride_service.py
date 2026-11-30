import uuid
from datetime import date, datetime, time, timezone

from sqlalchemy import select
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


def list_rides(
    db: Session,
    *,
    exclude_driver_id: uuid.UUID | None = None,
    origin: str | None = None,
    destination: str | None = None,
    departure_date: date | None = None,
    women_only: bool | None = None,
    min_available_seats: int = 1,
    viewer: User | None = None,
    limit: int = 50,
    offset: int = 0,
) -> list[Ride]:
    query = _ride_query().where(
        Ride.status == RideStatus.SCHEDULED,
        Ride.departure_time > datetime.now(timezone.utc),
        Ride.available_seats >= min_available_seats,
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

    query = (
        query.order_by(Ride.departure_time.asc(), Ride.id.asc())
        .limit(limit)
        .offset(offset)
    )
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
