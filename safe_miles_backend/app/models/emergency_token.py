import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.emergency_alert import EmergencyAlert
    from app.models.trusted_contact import TrustedContact


class EmergencyAccessToken(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "emergency_access_tokens"

    emergency_alert_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("emergency_alerts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    trusted_contact_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("trusted_contacts.id", ondelete="SET NULL"), nullable=True, index=True
    )
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    access_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_accessed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    emergency_alert: Mapped["EmergencyAlert"] = relationship(back_populates="access_tokens")
    trusted_contact: Mapped["TrustedContact | None"] = relationship()
