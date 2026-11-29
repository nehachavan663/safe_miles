"""guard available seats against negative values

Revision ID: c5f8e2b1a307
Revises: b4e7d9a1c205
Create Date: 2026-11-26 22:30:00.000000

"""
from collections.abc import Sequence

from alembic import op


revision: str = 'c5f8e2b1a307'
down_revision: str | Sequence[str] | None = 'b4e7d9a1c205'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_check_constraint(
        'ck_rides_available_seats_nonnegative',
        'rides',
        'available_seats >= 0',
    )


def downgrade() -> None:
    op.drop_constraint(
        'ck_rides_available_seats_nonnegative',
        'rides',
        type_='check',
    )
