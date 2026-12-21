from datetime import date
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Date, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import UserRole, str_enum

if TYPE_CHECKING:
    from app.models.booking import Booking
    from app.models.emergency_alert import EmergencyAlert
    from app.models.rating_review import RatingReview
    from app.models.ride import Ride
    from app.models.ride_request import RideRequest
    from app.models.safety_report import SafetyReport
    from app.models.trip_location import TripLocation
    from app.models.trusted_contact import TrustedContact
    from app.models.user_preference import UserPreference
    from app.models.verification import VerificationSubmission


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "users"

    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    username: Mapped[str] = mapped_column(String(30), unique=True, index=True, nullable=False)

    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(20), unique=True, index=True, nullable=True)
    gender: Mapped[str | None] = mapped_column(String(30), nullable=True)
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    role: Mapped[UserRole] = mapped_column(
        str_enum(UserRole, "user_role"),
        nullable=False,
        default=UserRole.PASSENGER,
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    is_verified: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    verification_status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="not_started",
        server_default="not_started",
    )

    rides_as_driver: Mapped[list["Ride"]] = relationship(
        back_populates="driver",
        foreign_keys="Ride.driver_id",
        cascade="all, delete-orphan",
    )
    ride_requests: Mapped[list["RideRequest"]] = relationship(
        back_populates="passenger",
        foreign_keys="RideRequest.passenger_id",
        cascade="all, delete-orphan",
    )
    bookings: Mapped[list["Booking"]] = relationship(
        back_populates="passenger",
        foreign_keys="Booking.passenger_id",
        cascade="all, delete-orphan",
    )
    trusted_contacts: Mapped[list["TrustedContact"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )
    preferences: Mapped["UserPreference | None"] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
        uselist=False,
    )
    trip_locations: Mapped[list["TripLocation"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )
    safety_reports_made: Mapped[list["SafetyReport"]] = relationship(
        back_populates="reporter",
        foreign_keys="SafetyReport.reporter_id",
        cascade="all, delete-orphan",
    )
    safety_reports_received: Mapped[list["SafetyReport"]] = relationship(
        back_populates="reported_user",
        foreign_keys="SafetyReport.reported_user_id",
    )
    emergency_alerts: Mapped[list["EmergencyAlert"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )
    reviews_written: Mapped[list["RatingReview"]] = relationship(
        back_populates="reviewer",
        foreign_keys="RatingReview.reviewer_id",
        cascade="all, delete-orphan",
    )
    reviews_received: Mapped[list["RatingReview"]] = relationship(
        back_populates="reviewee",
        foreign_keys="RatingReview.reviewee_id",
    )
    verification_submissions: Mapped[list["VerificationSubmission"]] = relationship(
        back_populates="user",
        foreign_keys="VerificationSubmission.user_id",
        cascade="all, delete-orphan",
    )
    verification_reviews: Mapped[list["VerificationSubmission"]] = relationship(
        back_populates="reviewer",
        foreign_keys="VerificationSubmission.reviewed_by_id",
    )
