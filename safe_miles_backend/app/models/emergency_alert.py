import uuid
from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Numeric, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, UUIDPrimaryKeyMixin
from app.models.enums import EmergencyAlertStatus, str_enum

if TYPE_CHECKING:
    from app.models.emergency_delivery import EmergencyAlertDelivery
    from app.models.emergency_token import EmergencyAccessToken
    from app.models.ride import Ride
    from app.models.user import User


class EmergencyAlert(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "emergency_alerts"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    ride_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("rides.id", ondelete="SET NULL"), nullable=True, index=True
    )
    latitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6), nullable=True)
    longitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6), nullable=True)
    location_recorded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    location_accuracy: Mapped[Decimal | None] = mapped_column(Numeric(8, 2), nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(
        String(120), nullable=True, index=True, unique=True
    )
    message: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[EmergencyAlertStatus] = mapped_column(
        str_enum(EmergencyAlertStatus, "emergency_alert_status"),
        nullable=False,
        default=EmergencyAlertStatus.ACTIVE,
    )
    triggered_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped["User"] = relationship(back_populates="emergency_alerts")
    ride: Mapped["Ride | None"] = relationship(back_populates="emergency_alerts")
    deliveries: Mapped[list["EmergencyAlertDelivery"]] = relationship(
        back_populates="emergency_alert", cascade="all, delete-orphan"
    )
    access_tokens: Mapped[list["EmergencyAccessToken"]] = relationship(
        back_populates="emergency_alert", cascade="all, delete-orphan"
    )
