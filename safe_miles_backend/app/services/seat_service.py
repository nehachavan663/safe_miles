import uuid
from collections.abc import Iterable

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.booking import Booking
from app.models.enums import BookingStatus


def committed_seat_total(db: Session, ride_id: uuid.UUID) -> int:
    total = db.scalar(
        select(func.coalesce(func.sum(Booking.seats_booked), 0)).where(
            Booking.ride_id == ride_id,
            Booking.status.in_([BookingStatus.CONFIRMED, BookingStatus.COMPLETED]),
        )
    )
    return int(total or 0)


def committed_seat_totals(
    db: Session,
    ride_ids: Iterable[uuid.UUID],
) -> dict[uuid.UUID, int]:
    """Return committed seat totals for many rides in one grouped query."""
    unique_ids = set(ride_ids)
    if not unique_ids:
        return {}

    rows = db.execute(
        select(
            Booking.ride_id,
            func.coalesce(func.sum(Booking.seats_booked), 0),
        )
        .where(
            Booking.ride_id.in_(unique_ids),
            Booking.status.in_([BookingStatus.CONFIRMED, BookingStatus.COMPLETED]),
        )
        .group_by(Booking.ride_id)
    ).all()
    return {ride_id: int(total or 0) for ride_id, total in rows}
