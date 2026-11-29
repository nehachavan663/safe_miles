"""add ride capacity seats

Revision ID: f4a8d1b6c932
Revises: e8b1c4a6d920
Create Date: 2026-11-29 15:00:00.000000

"""
from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'f4a8d1b6c932'
down_revision: str | Sequence[str] | None = 'e8b1c4a6d920'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        'rides',
        sa.Column('capacity_seats', sa.Integer(), nullable=True),
    )
    op.execute(
        """
        UPDATE rides
        SET capacity_seats = available_seats + COALESCE(
            (
                SELECT SUM(bookings.seats_booked)
                FROM bookings
                WHERE bookings.ride_id = rides.id
                  AND bookings.status IN ('confirmed', 'completed')
            ),
            0
        )
        """
    )
    op.alter_column(
        'rides',
        'capacity_seats',
        existing_type=sa.Integer(),
        nullable=False,
        server_default='1',
    )
    op.create_check_constraint(
        'ck_rides_capacity_seats_positive',
        'rides',
        'capacity_seats >= 1',
    )


def downgrade() -> None:
    op.drop_constraint('ck_rides_capacity_seats_positive', 'rides')
    op.drop_column('rides', 'capacity_seats')
