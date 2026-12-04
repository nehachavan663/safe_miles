import uuid
from collections.abc import Iterable
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.enums import RideStatus
from app.models.rating_review import RatingReview
from app.models.ride import Ride
from app.models.user import User


@dataclass(frozen=True)
class DriverStats:
    average_rating: float | None
    rating_count: int
    completed_trips: int


def get_driver_stats(
    db: Session,
    driver_ids: Iterable[uuid.UUID],
) -> dict[uuid.UUID, DriverStats]:
    """Return aggregated public trust statistics for the requested drivers.

    Ratings and completed trips are aggregated in grouped queries and joined
    back to the requested users, avoiding one query per ride.
    """
    unique_ids = set(driver_ids)
    if not unique_ids:
        return {}

    rating_totals = (
        select(
            RatingReview.reviewee_id.label("driver_id"),
            func.avg(RatingReview.rating).label("average_rating"),
            func.count(RatingReview.id).label("rating_count"),
        )
        .where(RatingReview.reviewee_id.in_(unique_ids))
        .group_by(RatingReview.reviewee_id)
        .subquery()
    )
    completed_totals = (
        select(
            Ride.driver_id.label("driver_id"),
            func.count(Ride.id).label("completed_trips"),
        )
        .where(
            Ride.driver_id.in_(unique_ids),
            Ride.status == RideStatus.COMPLETED,
        )
        .group_by(Ride.driver_id)
        .subquery()
    )

    rows = db.execute(
        select(
            User.id,
            rating_totals.c.average_rating,
            rating_totals.c.rating_count,
            completed_totals.c.completed_trips,
        )
        .outerjoin(rating_totals, rating_totals.c.driver_id == User.id)
        .outerjoin(completed_totals, completed_totals.c.driver_id == User.id)
        .where(User.id.in_(unique_ids))
    ).all()

    return {
        driver_id: DriverStats(
            average_rating=(
                round(float(average_rating), 2) if average_rating is not None else None
            ),
            rating_count=int(rating_count or 0),
            completed_trips=int(completed_trips or 0),
        )
        for driver_id, average_rating, rating_count, completed_trips in rows
    }
