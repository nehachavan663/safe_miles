import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import VerificationSubmissionStatus, str_enum

if TYPE_CHECKING:
    from app.models.user import User


class VerificationSubmission(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A single identity-verification document submission.

    Each resubmission creates a new row so the complete review history is
    retained. Documents are stored privately and are only readable by admins.
    """

    __tablename__ = "verification_submissions"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    document_type: Mapped[str] = mapped_column(String(40), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_filename: Mapped[str] = mapped_column(
        String(255), nullable=False, unique=True, index=True
    )
    content_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_size: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[VerificationSubmissionStatus] = mapped_column(
        str_enum(VerificationSubmissionStatus, "verification_submission_status"),
        nullable=False,
        default=VerificationSubmissionStatus.PENDING,
    )
    rejection_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped["User"] = relationship(
        back_populates="verification_submissions",
        foreign_keys=[user_id],
    )
    reviewer: Mapped["User | None"] = relationship(
        back_populates="verification_reviews",
        foreign_keys=[reviewed_by_id],
    )
