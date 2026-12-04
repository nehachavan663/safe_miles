import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import DeliveryChannel, DeliveryStatus, str_enum

if TYPE_CHECKING:
    from app.models.emergency_alert import EmergencyAlert
    from app.models.trusted_contact import TrustedContact


class EmergencyAlertDelivery(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "emergency_alert_deliveries"

    __table_args__ = (
        UniqueConstraint(
            "emergency_alert_id",
            "channel",
            "destination_key",
            name="uq_delivery_alert_channel_destination",
        ),
    )

    emergency_alert_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("emergency_alerts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    trusted_contact_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("trusted_contacts.id", ondelete="SET NULL"), nullable=True, index=True
    )
    channel: Mapped[DeliveryChannel] = mapped_column(
        str_enum(DeliveryChannel, "delivery_channel"), nullable=False
    )
    recipient: Mapped[str] = mapped_column(String(255), nullable=False)
    destination_key: Mapped[str | None] = mapped_column(String(64), nullable=True)
    contact_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    provider: Mapped[str] = mapped_column(String(50), nullable=False)
    provider_message_id: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    status: Mapped[DeliveryStatus] = mapped_column(
        str_enum(DeliveryStatus, "delivery_status"),
        nullable=False,
        default=DeliveryStatus.PENDING,
        index=True,
    )
    attempt_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_attempt_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    next_retry_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    failed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    failure_code: Mapped[str | None] = mapped_column(String(100), nullable=True)
    failure_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)

    emergency_alert: Mapped["EmergencyAlert"] = relationship(back_populates="deliveries")
    trusted_contact: Mapped["TrustedContact | None"] = relationship()
