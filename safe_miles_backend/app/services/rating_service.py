import uuid

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.booking import Booking
from app.models.enums import BookingStatus, RideStatus
from app.models.rating_review import RatingReview
from app.models.ride import Ride
from app.models.user import User
from app.schemas.safety import RatingCreate


class RatingForbiddenError(Exception):
    pass


class RatingStateError(Exception):
    pass


class DuplicateRatingError(Exception):
    pass


def _completed_ride(db: Session, ride_id: uuid.UUID) -> Ride:
    ride = db.get(Ride, ride_id)
    if ride is None or ride.status != RideStatus.COMPLETED:
        raise RatingStateError("Only completed trips can be rated.")
    return ride


def _passenger_ids(db: Session, ride: Ride) -> set[uuid.UUID]:
    return set(
        db.scalars(
            select(Booking.passenger_id).where(
                Booking.ride_id == ride.id,
                Booking.status.in_([BookingStatus.CONFIRMED, BookingStatus.COMPLETED]),
            )
        ).all()
    )


def create_rating(
    db: Session, user: User, payload: RatingCreate
) -> RatingReview:
    ride = _completed_ride(db, payload.ride_id)
    is_driver = ride.driver_id == user.id
    passengers = _passenger_ids(db, ride)
    is_passenger = user.id in passengers

    if not is_driver and not is_passenger:
        raise RatingForbiddenError
    if is_driver:
        if payload.reviewee_id not in passengers:
            raise RatingForbiddenError
    elif payload.reviewee_id != ride.driver_id:
        raise RatingForbiddenError
    if payload.reviewee_id == user.id:
        raise RatingForbiddenError

    review = RatingReview(
        ride_id=ride.id,
        reviewer_id=user.id,
        reviewee_id=payload.reviewee_id,
        rating=payload.rating,
        comment=payload.comment,
    )
    try:
        db.add(review)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise DuplicateRatingError from exc
    db.refresh(review)
    return review


def list_written(db: Session, user: User) -> list[RatingReview]:
    query = (
        select(RatingReview)
        .where(RatingReview.reviewer_id == user.id)
        .order_by(RatingReview.created_at.desc())
    )
    return list(db.scalars(query).all())


def list_received(db: Session, user: User) -> list[RatingReview]:
    query = (
        select(RatingReview)
        .where(RatingReview.reviewee_id == user.id)
        .order_by(RatingReview.created_at.desc())
    )
    return list(db.scalars(query).all())
