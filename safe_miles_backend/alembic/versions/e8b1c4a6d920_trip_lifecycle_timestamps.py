"""add trip lifecycle timestamps

Revision ID: e8b1c4a6d920
Revises: d7a3b4e9f201
Create Date: 2026-11-26 23:30:00.000000

"""
from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'e8b1c4a6d920'
down_revision: str | Sequence[str] | None = 'd7a3b4e9f201'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        'rides',
        sa.Column('started_at', sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        'rides',
        sa.Column('completed_at', sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column('rides', 'completed_at')
    op.drop_column('rides', 'started_at')
