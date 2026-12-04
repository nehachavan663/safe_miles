import uuid
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import SafetyReportStatus, str_enum

if TYPE_CHECKING:
    from app.models.ride import Ride
    from app.models.user import User


class SafetyReport(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "safety_reports"

    reporter_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reported_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    ride_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("rides.id", ondelete="SET NULL"), nullable=True, index=True
    )
    category: Mapped[str] = mapped_column(String(60), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[SafetyReportStatus] = mapped_column(
        str_enum(SafetyReportStatus, "safety_report_status"),
        nullable=False,
        default=SafetyReportStatus.OPEN,
    )

    reporter: Mapped["User"] = relationship(
        back_populates="safety_reports_made", foreign_keys=[reporter_id]
    )
    reported_user: Mapped["User | None"] = relationship(
        back_populates="safety_reports_received",
        foreign_keys=[reported_user_id],
    )
    ride: Mapped["Ride | None"] = relationship(back_populates="safety_reports")
