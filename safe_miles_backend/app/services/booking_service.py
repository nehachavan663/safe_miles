import uuid
from datetime import datetime, timezone

from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.models.booking import Booking
from app.models.enums import BookingStatus, RideRequestStatus, RideStatus
from app.models.notification import Notification
from app.models.ride import Ride
from app.models.ride_request import RideRequest
from app.models.user import User
from app.schemas.booking import JoinRequestCreate
from app.services.notification_service import notify as _notify
from app.services.matching_service import (
    WomenOnlyEligibilityError,
    is_women_only_eligible,
)
from app.services.seat_service import committed_seat_total


class BookingServiceError(Exception):
    """Base class for expected booking workflow failures."""


class RideNotFoundError(BookingServiceError):
    pass


class RideForbiddenError(BookingServiceError):
    pass


class InvalidRideStateError(BookingServiceError):
    pass


class InvalidSeatRequestError(BookingServiceError):
    pass


class DuplicateJoinRequestError(BookingServiceError):
    pass


class BookingConflictError(BookingServiceError):
    pass


class RequestNotFoundError(BookingServiceError):
    pass


class InvalidRequestStateError(BookingServiceError):
    pass


class InsufficientSeatsError(BookingServiceError):
    pass


def _ride_query():
    return select(Ride).options(joinedload(Ride.driver))


def _request_query():
    return (
        select(RideRequest)
        .options(
            joinedload(RideRequest.ride).joinedload(Ride.driver),
            joinedload(RideRequest.passenger),
        )
    )


def _get_ride(db: Session, ride_id: uuid.UUID) -> Ride:
    ride = db.scalar(_ride_query().where(Ride.id == ride_id))
    if ride is None:
        raise RideNotFoundError
    return ride


def _get_locked_ride(db: Session, ride_id: uuid.UUID) -> Ride:
    ride = db.scalar(
        select(Ride).where(Ride.id == ride_id).with_for_update(of=Ride)
    )
    if ride is None:
        raise RideNotFoundError
    return ride


def _get_request(db: Session, request_id: uuid.UUID) -> RideRequest:
    request = db.scalar(_request_query().where(RideRequest.id == request_id))
    if request is None:
        raise RequestNotFoundError
    return request


def _get_locked_request(db: Session, request_id: uuid.UUID) -> RideRequest:
    request = db.scalar(
        _request_query()
        .where(RideRequest.id == request_id)
        .with_for_update(of=RideRequest)
    )
    if request is None:
        raise RequestNotFoundError
    return request


def create_join_request(
    db: Session, passenger: User, payload: JoinRequestCreate
) -> RideRequest:
    ride = _get_locked_ride(db, payload.ride_id)
    if ride.driver_id == passenger.id:
        raise RideForbiddenError("You cannot request to join your own ride.")
    if (
        ride.status != RideStatus.SCHEDULED
        or ride.departure_time <= datetime.now(timezone.utc)
    ):
        raise InvalidRideStateError("This ride is not open for new requests.")
    if ride.women_only and not is_women_only_eligible(passenger):
        raise WomenOnlyEligibilityError

    seats = payload.seats_requested
    committed_seats = committed_seat_total(db, ride.id)
    available_seats = max(ride.capacity_seats - committed_seats, 0)
    ride.available_seats = available_seats
    if seats < 1 or seats > 8 or seats > available_seats:
        raise InvalidSeatRequestError(
            "Choose a seat count within the ride's available seats."
        )

    duplicate = db.scalar(
        select(RideRequest.id)
        .where(
            RideRequest.passenger_id == passenger.id,
            RideRequest.ride_id == ride.id,
            RideRequest.status.in_(
                [RideRequestStatus.PENDING, RideRequestStatus.APPROVED]
            ),
        )
        .limit(1)
    )
    if duplicate is not None:
        raise DuplicateJoinRequestError

    request = RideRequest(
        passenger_id=passenger.id,
        ride_id=ride.id,
        pickup_name=ride.origin_name,
        pickup_latitude=ride.origin_latitude,
        pickup_longitude=ride.origin_longitude,
        dropoff_name=ride.destination_name,
        dropoff_latitude=ride.destination_latitude,
        dropoff_longitude=ride.destination_longitude,
        desired_departure_time=ride.departure_time,
        seats_requested=seats,
        status=RideRequestStatus.PENDING,
    )
    try:
        db.add(request)
        db.flush()
        _notify(
            db,
            passenger.id,
            "join_request_submitted",
            "Request sent",
            f"Your request for {seats} seat(s) on {ride.origin_name} to "
            f"{ride.destination_name} is pending the driver's approval.",
            str(request.id),
        )
        _notify(
            db,
            ride.driver_id,
            "join_request_received",
            "New join request",
            f"{passenger.full_name} requested {seats} seat(s) for your ride "
            f"from {ride.origin_name} to {ride.destination_name}.",
            str(request.id),
        )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        duplicate = db.scalar(
            select(RideRequest.id)
            .where(
                RideRequest.passenger_id == passenger.id,
                RideRequest.ride_id == payload.ride_id,
                RideRequest.status.in_(
                    [RideRequestStatus.PENDING, RideRequestStatus.APPROVED]
                ),
            )
            .limit(1)
        )
        if duplicate is not None:
            raise DuplicateJoinRequestError from exc
        raise BookingConflictError(
            "The join request could not be created because the ride state changed."
        ) from exc
    except Exception:
        db.rollback()
        raise
    return _get_request(db, request.id)


def list_incoming_requests(db: Session, driver: User) -> list[RideRequest]:
    query = (
        _request_query()
        .join(Ride, Ride.id == RideRequest.ride_id)
        .where(Ride.driver_id == driver.id)
        .order_by(RideRequest.created_at.desc())
    )
    return list(db.scalars(query).all())


def list_outgoing_requests(db: Session, passenger: User) -> list[RideRequest]:
    query = (
        _request_query()
        .where(RideRequest.passenger_id == passenger.id)
        .order_by(RideRequest.created_at.desc())
    )
    return list(db.scalars(query).all())


def list_bookings(db: Session, user: User) -> list[Booking]:
    query = (
        select(Booking)
        .options(
            joinedload(Booking.ride).joinedload(Ride.driver),
            joinedload(Booking.passenger),
        )
        .join(Ride, Ride.id == Booking.ride_id)
        .where(or_(Booking.passenger_id == user.id, Ride.driver_id == user.id))
        .order_by(Booking.created_at.desc())
    )
    return list(db.scalars(query).all())


def decide_request(
    db: Session, driver: User, request_id: uuid.UUID, approve: bool
) -> RideRequest:
    request = _get_locked_request(db, request_id)
    ride = db.scalar(
        select(Ride)
        .where(Ride.id == request.ride_id)
        .with_for_update(of=Ride)
    )
    if ride is None:
        raise RideNotFoundError
    if ride.driver_id != driver.id:
        raise RideForbiddenError("Only the ride's driver can decide on requests.")
    if request.passenger_id == driver.id:
        raise RideForbiddenError("You cannot decide on your own join request.")
    if request.status != RideRequestStatus.PENDING:
        raise InvalidRequestStateError("This request has already been decided.")

    try:
        if approve:
            if (
                ride.status != RideStatus.SCHEDULED
                or ride.started_at is not None
                or ride.departure_time <= datetime.now(timezone.utc)
            ):
                raise InvalidRideStateError(
                    "This ride is no longer scheduled and cannot be approved."
                )
            if ride.women_only and (
                not is_women_only_eligible(request.passenger)
                or not is_women_only_eligible(driver)
            ):
                raise WomenOnlyEligibilityError

            committed_seats = committed_seat_total(db, ride.id)
            available_seats = max(ride.capacity_seats - committed_seats, 0)
            if request.seats_requested > available_seats:
                raise InsufficientSeatsError(
                    "Not enough seats remain to approve this request."
                )

            booking = db.scalar(
                select(Booking)
                .where(
                    Booking.ride_id == ride.id,
                    Booking.passenger_id == request.passenger_id,
                )
                .with_for_update(of=Booking)
            )
            if booking is not None and booking.status == BookingStatus.CONFIRMED:
                raise InvalidRequestStateError(
                    "This passenger already has a confirmed booking."
                )
            if booking is None:
                booking = Booking(
                    ride_id=ride.id,
                    passenger_id=request.passenger_id,
                )
                db.add(booking)
            booking.seats_booked = request.seats_requested
            booking.total_price = ride.price_per_seat * request.seats_requested
            booking.status = BookingStatus.CONFIRMED

            ride.available_seats = max(
                ride.capacity_seats - committed_seats - request.seats_requested,
                0,
            )
            request.status = RideRequestStatus.APPROVED
            _notify(
                db,
                request.passenger_id,
                "join_request_approved",
                "Request approved",
                f"Your request for {ride.origin_name} to "
                f"{ride.destination_name} was approved.",
                str(request.id),
            )
        else:
            request.status = RideRequestStatus.REJECTED
            _notify(
                db,
                request.passenger_id,
                "join_request_rejected",
                "Request update",
                f"Your request for {ride.origin_name} to "
                f"{ride.destination_name} was not approved.",
                str(request.id),
            )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise InvalidRequestStateError(
            "The request changed while it was being processed. Please review it again."
        ) from exc
    except Exception:
        db.rollback()
        raise
    return _get_request(db, request.id)


def cancel_request(
    db: Session, passenger: User, request_id: uuid.UUID
) -> RideRequest:
    request = _get_locked_request(db, request_id)
    if request.passenger_id != passenger.id:
        raise RideForbiddenError("You can only cancel your own requests.")
    if request.status not in (
        RideRequestStatus.PENDING,
        RideRequestStatus.APPROVED,
    ):
        raise InvalidRequestStateError("This request can no longer be cancelled.")

    ride = db.scalar(
        select(Ride)
        .where(Ride.id == request.ride_id)
        .with_for_update(of=Ride)
    )
    if ride is None:
        raise RideNotFoundError

    try:
        if request.status == RideRequestStatus.APPROVED:
            if ride.status != RideStatus.SCHEDULED or ride.started_at is not None:
                raise InvalidRideStateError(
                    "This trip has already started and its booking can no longer be cancelled."
                )
            booking = db.scalar(
                select(Booking)
                .where(
                    Booking.ride_id == ride.id,
                    Booking.passenger_id == passenger.id,
                    Booking.status == BookingStatus.CONFIRMED,
                )
                .with_for_update(of=Booking)
            )
            if booking is None:
                raise InvalidRequestStateError(
                    "No confirmed booking is available to cancel."
                )
            booking.status = BookingStatus.CANCELLED
            db.flush()
            committed_seats = committed_seat_total(db, ride.id)
            ride.available_seats = max(ride.capacity_seats - committed_seats, 0)
            _notify(
                db,
                ride.driver_id,
                "booking_cancelled",
                "Booking cancelled",
                f"{passenger.full_name} cancelled {booking.seats_booked} "
                "seat(s) on your ride.",
                str(request.id),
            )
            _notify(
                db,
                passenger.id,
                "booking_cancelled",
                "Booking cancelled",
                f"Your booking for {ride.origin_name} to "
                f"{ride.destination_name} was cancelled and seats were restored.",
                str(request.id),
            )
        else:
            _notify(
                db,
                ride.driver_id,
                "join_request_cancelled",
                "Join request withdrawn",
                f"{passenger.full_name} withdrew a join request.",
                str(request.id),
            )
        request.status = RideRequestStatus.CANCELLED
        db.commit()
    except Exception:
        db.rollback()
        raise
    return _get_request(db, request.id)


def list_notifications(db: Session, user: User, limit: int = 50):
    query = (
        select(Notification)
        .where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(limit)
    )
    return list(db.scalars(query).all())


def mark_notification_read(
    db: Session, user: User, notification_id: uuid.UUID
) -> Notification:
    notification = db.get(Notification, notification_id)
    if notification is None or notification.user_id != user.id:
        raise RideForbiddenError("Notification not available.")
    notification.is_read = True
    db.commit()
    db.refresh(notification)
    return notification


def mark_all_notifications_read(db: Session, user: User) -> list[Notification]:
    notifications = list(
        db.scalars(
            select(Notification).where(
                Notification.user_id == user.id,
                Notification.is_read.is_(False),
            )
        ).all()
    )
    for notification in notifications:
        notification.is_read = True
    db.commit()
    for notification in notifications:
        db.refresh(notification)
    return notifications
