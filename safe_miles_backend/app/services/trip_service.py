import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.models.booking import Booking
from app.models.enums import BookingStatus, RideStatus
from app.models.ride import Ride
from app.models.user import User
from app.schemas.booking import RequestPassengerRead
from app.schemas.ride import RideDriverRead
from app.schemas.trip import TripBookingRead, TripRead
from app.services.matching_service import is_women_only_eligible
from app.services.notification_service import notify_many


class TripServiceError(Exception):
    """Base class for expected trip workflow failures."""


class TripNotFoundError(TripServiceError):
    pass


class TripForbiddenError(TripServiceError):
    pass


class InvalidTripStateError(TripServiceError):
    pass


ACTIVE_TRIP_BOOKING_STATUSES = (BookingStatus.CONFIRMED, BookingStatus.COMPLETED)


def _trip_query():
    return select(Ride).options(
        joinedload(Ride.driver),
        joinedload(Ride.bookings).joinedload(Booking.passenger),
    )


def _booking_read(booking: Booking) -> TripBookingRead:
    return TripBookingRead(
        id=booking.id,
        passenger=RequestPassengerRead.model_validate(booking.passenger),
        seats_booked=booking.seats_booked,
        total_price=booking.total_price,
        status=booking.status,
        created_at=booking.created_at,
    )


def _trip_read(ride: Ride, viewer: User) -> TripRead:
    bookings = sorted(
        (
            item
            for item in ride.bookings
            if item.status in ACTIVE_TRIP_BOOKING_STATUSES
        ),
        key=lambda item: item.created_at,
    )
    is_driver = ride.driver_id == viewer.id
    if is_driver:
        own = None
    else:
        own = next(
            (item for item in bookings if item.passenger_id == viewer.id), None
        )

    return TripRead(
        id=ride.id,
        status=ride.status,
        origin_name=ride.origin_name,
        origin_latitude=ride.origin_latitude,
        origin_longitude=ride.origin_longitude,
        destination_name=ride.destination_name,
        destination_latitude=ride.destination_latitude,
        destination_longitude=ride.destination_longitude,
        departure_time=ride.departure_time,
        started_at=ride.started_at,
        completed_at=ride.completed_at,
        available_seats=ride.available_seats,
        capacity_seats=ride.capacity_seats,
        price_per_seat=ride.price_per_seat,
        vehicle_make=ride.vehicle_make,
        vehicle_type=ride.vehicle_type,
        vehicle_plate=ride.vehicle_plate,
        women_only=ride.women_only,
        driver=RideDriverRead.model_validate(ride.driver),
        bookings=[_booking_read(item) for item in bookings],
        viewer_role="driver" if is_driver else "passenger",
        your_booking=_booking_read(own) if own is not None else None,
    )


def list_trips(db: Session, user: User) -> list[TripRead]:
    query = (
        _trip_query()
        .distinct()
        .join(Booking, Booking.ride_id == Ride.id)
        .where(
            Booking.status.in_(ACTIVE_TRIP_BOOKING_STATUSES),
            or_(
                Booking.passenger_id == user.id,
                Ride.driver_id == user.id,
            ),
        )
        .order_by(Ride.departure_time.desc())
    )
    rides = db.scalars(query).unique().all()
    return [
        _trip_read(ride, user)
        for ride in rides
        if not ride.women_only or is_women_only_eligible(user)
    ]


def get_trip(db: Session, ride_id: uuid.UUID, user: User) -> TripRead:
    ride = db.scalar(_trip_query().where(Ride.id == ride_id))
    if ride is None:
        raise TripNotFoundError
    is_driver = ride.driver_id == user.id
    is_passenger = any(
        item.passenger_id == user.id
        and item.status in ACTIVE_TRIP_BOOKING_STATUSES
        for item in ride.bookings
    )
    has_active_booking = any(
        item.status in ACTIVE_TRIP_BOOKING_STATUSES for item in ride.bookings
    )
    if not has_active_booking or (not is_driver and not is_passenger):
        raise TripNotFoundError
    if ride.women_only and not is_women_only_eligible(user):
        raise TripNotFoundError
    return _trip_read(ride, user)


def _locked_ride(db: Session, ride_id: uuid.UUID) -> Ride:
    ride = db.scalar(select(Ride).where(Ride.id == ride_id).with_for_update())
    if ride is None:
        raise TripNotFoundError
    return ride


def _is_participant(db: Session, ride: Ride, user: User) -> bool:
    active_booking = db.scalar(
        select(Booking.id)
        .where(
            Booking.ride_id == ride.id,
            Booking.status.in_(ACTIVE_TRIP_BOOKING_STATUSES),
        )
        .limit(1)
    )
    if active_booking is None:
        return False
    if ride.driver_id == user.id:
        return True
    return (
        db.scalar(
            select(Booking.id)
            .where(
                Booking.ride_id == ride.id,
                Booking.passenger_id == user.id,
                Booking.status.in_(ACTIVE_TRIP_BOOKING_STATUSES),
            )
            .limit(1)
        )
        is not None
    )


def _confirmed_passenger_ids(db: Session, ride_id: uuid.UUID) -> list[uuid.UUID]:
    return list(
        db.scalars(
            select(Booking.passenger_id).where(
                Booking.ride_id == ride_id,
                Booking.status == BookingStatus.CONFIRMED,
            )
        ).all()
    )


def start_trip(db: Session, ride_id: uuid.UUID, driver: User) -> TripRead:
    ride = _locked_ride(db, ride_id)
    if not _is_participant(db, ride, driver):
        raise TripNotFoundError
    if ride.driver_id != driver.id:
        raise TripForbiddenError("Only the ride's driver can start this trip.")
    if ride.status != RideStatus.SCHEDULED or ride.started_at is not None:
        raise InvalidTripStateError("Only scheduled trips can be started.")
    if ride.women_only and not is_women_only_eligible(driver):
        raise TripForbiddenError("The driver is not eligible for a women-only trip.")

    window = timedelta(minutes=settings.TRIP_START_WINDOW_MINUTES)
    earliest = ride.departure_time - window
    latest = ride.departure_time + window
    now = datetime.now(timezone.utc)
    if now < earliest or now > latest:
        raise InvalidTripStateError(
            "The trip can only be started within its departure window."
        )

    try:
        ride.status = RideStatus.IN_PROGRESS
        ride.started_at = datetime.now(timezone.utc)
        passenger_ids = _confirmed_passenger_ids(db, ride.id)
        notify_many(
            db,
            [driver.id, *passenger_ids],
            "trip_started",
            "Trip started",
            f"The trip from {ride.origin_name} to {ride.destination_name} has started.",
            str(ride.id),
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    return get_trip(db, ride_id, driver)


def complete_trip(db: Session, ride_id: uuid.UUID, driver: User) -> TripRead:
    ride = _locked_ride(db, ride_id)
    if not _is_participant(db, ride, driver):
        raise TripNotFoundError
    if ride.driver_id != driver.id:
        raise TripForbiddenError("Only the ride's driver can complete this trip.")
    if ride.status != RideStatus.IN_PROGRESS:
        raise InvalidTripStateError("Only a started trip can be completed.")

    try:
        ride.status = RideStatus.COMPLETED
        ride.completed_at = datetime.now(timezone.utc)
        bookings = list(
            db.scalars(
                select(Booking)
                .where(
                    Booking.ride_id == ride.id,
                    Booking.status == BookingStatus.CONFIRMED,
                )
                .with_for_update()
            ).all()
        )
        passenger_ids = []
        for booking in bookings:
            booking.status = BookingStatus.COMPLETED
            passenger_ids.append(booking.passenger_id)
        notify_many(
            db,
            [driver.id, *passenger_ids],
            "trip_completed",
            "Trip completed",
            f"The trip from {ride.origin_name} to {ride.destination_name} is complete.",
            str(ride.id),
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    return get_trip(db, ride_id, driver)
