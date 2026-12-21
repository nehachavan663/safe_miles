import uuid
from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import RideStatus, str_enum

if TYPE_CHECKING:
    from app.models.booking import Booking
    from app.models.emergency_alert import EmergencyAlert
    from app.models.rating_review import RatingReview
    from app.models.ride_request import RideRequest
    from app.models.safety_report import SafetyReport
    from app.models.trip_location import TripLocation
    from app.models.user import User


class Ride(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "rides"
    __table_args__ = (
        CheckConstraint("available_seats >= 0", name="ck_rides_available_seats_nonnegative"),
        CheckConstraint("capacity_seats >= 1", name="ck_rides_capacity_seats_positive"),
    )
    driver_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    origin_name: Mapped[str] = mapped_column(String(255), nullable=False)
    origin_latitude: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)
    origin_longitude: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)
    destination_name: Mapped[str] = mapped_column(String(255), nullable=False)
    destination_latitude: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)
    destination_longitude: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)
    departure_time: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    available_seats: Mapped[int] = mapped_column(
        Integer, nullable=False, default=1, server_default="1"
    )
    capacity_seats: Mapped[int] = mapped_column(
        Integer, nullable=False, default=1, server_default="1"
    )
    price_per_seat: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), nullable=False, default=0, server_default="0"
    )
    total_price: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    vehicle_make: Mapped[str | None] = mapped_column(String(120), nullable=True)
    vehicle_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    legacy_vehicle_model: Mapped[str | None] = mapped_column(
        "vehicle_model", String(120), nullable=True
    )
    vehicle_plate: Mapped[str | None] = mapped_column(String(30), nullable=True)
    women_only: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    status: Mapped[RideStatus] = mapped_column(
        str_enum(RideStatus, "ride_status"),
        nullable=False,
        default=RideStatus.SCHEDULED,
    )
    hidden_from_owner_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    driver: Mapped["User"] = relationship(
        back_populates="rides_as_driver", foreign_keys=[driver_id]
    )
    requests: Mapped[list["RideRequest"]] = relationship(
        back_populates="ride", cascade="all, delete-orphan"
    )
    bookings: Mapped[list["Booking"]] = relationship(
        back_populates="ride", cascade="all, delete-orphan"
    )
    trip_locations: Mapped[list["TripLocation"]] = relationship(
        back_populates="ride", cascade="all, delete-orphan"
    )
    safety_reports: Mapped[list["SafetyReport"]] = relationship(back_populates="ride")
    emergency_alerts: Mapped[list["EmergencyAlert"]] = relationship(back_populates="ride")
    reviews: Mapped[list["RatingReview"]] = relationship(
        back_populates="ride", cascade="all, delete-orphan"
    )
