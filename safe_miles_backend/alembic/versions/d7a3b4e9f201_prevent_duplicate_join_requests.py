"""prevent duplicate active join requests at the database level

Revision ID: d7a3b4e9f201
Revises: c5f8e2b1a307
Create Date: 2026-11-26 22:45:00.000000

"""
from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'd7a3b4e9f201'
down_revision: str | Sequence[str] | None = 'c5f8e2b1a307'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_index(
        'uq_active_ride_request',
        'ride_requests',
        ['passenger_id', 'ride_id'],
        unique=True,
        postgresql_where=sa.text("status IN ('pending', 'approved')"),
    )


def downgrade() -> None:
    op.drop_index('uq_active_ride_request', table_name='ride_requests')
