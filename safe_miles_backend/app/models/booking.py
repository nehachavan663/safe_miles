import uuid
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Integer, Numeric, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import BookingStatus, str_enum

if TYPE_CHECKING:
    from app.models.ride import Ride
    from app.models.user import User


class Booking(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "bookings"

    __table_args__ = (
        UniqueConstraint("ride_id", "passenger_id", name="uq_booking_ride_passenger"),
    )

    ride_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("rides.id", ondelete="CASCADE"), nullable=False, index=True
    )
    passenger_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    seats_booked: Mapped[int] = mapped_column(
        Integer, nullable=False, default=1, server_default="1"
    )
    total_price: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), nullable=False, default=0, server_default="0"
    )
    status: Mapped[BookingStatus] = mapped_column(
        str_enum(BookingStatus, "booking_status"),
        nullable=False,
        default=BookingStatus.CONFIRMED,
    )

    ride: Mapped["Ride"] = relationship(back_populates="bookings")
    passenger: Mapped["User"] = relationship(back_populates="bookings", foreign_keys=[passenger_id])
