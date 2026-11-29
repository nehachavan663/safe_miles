import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.booking import Booking
from app.models.enums import BookingStatus


def committed_seat_total(db: Session, ride_id: uuid.UUID) -> int:
    total = db.scalar(
        select(func.coalesce(func.sum(Booking.seats_booked), 0)).where(
            Booking.ride_id == ride_id,
            Booking.status.in_(
                [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]
            ),
        )
    )
    return int(total or 0)
