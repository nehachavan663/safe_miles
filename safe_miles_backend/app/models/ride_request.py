import uuid
from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Index, Integer, Numeric, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import RideRequestStatus, str_enum

if TYPE_CHECKING:
    from app.models.ride import Ride
    from app.models.user import User


class RideRequest(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "ride_requests"

    __table_args__ = (
        Index(
            "uq_active_ride_request",
            "passenger_id",
            "ride_id",
            unique=True,
            postgresql_where=text("status IN ('pending', 'approved')"),
        ),
    )

    passenger_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    ride_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("rides.id", ondelete="SET NULL"), nullable=True, index=True
    )
    pickup_name: Mapped[str] = mapped_column(String(255), nullable=False)
    pickup_latitude: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)
    pickup_longitude: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)
    dropoff_name: Mapped[str] = mapped_column(String(255), nullable=False)
    dropoff_latitude: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)
    dropoff_longitude: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)
    desired_departure_time: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    seats_requested: Mapped[int] = mapped_column(
        Integer, nullable=False, default=1, server_default="1"
    )
    status: Mapped[RideRequestStatus] = mapped_column(
        str_enum(RideRequestStatus, "ride_request_status"),
        nullable=False,
        default=RideRequestStatus.PENDING,
    )

    passenger: Mapped["User"] = relationship(
        back_populates="ride_requests", foreign_keys=[passenger_id]
    )
    ride: Mapped["Ride | None"] = relationship(back_populates="requests")
