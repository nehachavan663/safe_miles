import uuid
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, ForeignKey, SmallInteger, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.ride import Ride
    from app.models.user import User


class RatingReview(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "ratings_reviews"

    __table_args__ = (
        CheckConstraint("rating >= 1 AND rating <= 5", name="ck_rating_range"),
        UniqueConstraint("ride_id", "reviewer_id", "reviewee_id", name="uq_review_per_ride"),
    )

    ride_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("rides.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reviewer_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reviewee_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    rating: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)

    ride: Mapped["Ride"] = relationship(back_populates="reviews")
    reviewer: Mapped["User"] = relationship(
        back_populates="reviews_written", foreign_keys=[reviewer_id]
    )
    reviewee: Mapped["User"] = relationship(
        back_populates="reviews_received", foreign_keys=[reviewee_id]
    )
