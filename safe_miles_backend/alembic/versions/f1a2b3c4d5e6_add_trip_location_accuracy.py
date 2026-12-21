"""add trip location accuracy

Revision ID: f1a2b3c4d5e6
Revises: f3a7c9e1d4b2
Create Date: 2026-12-21 10:00:00.000000

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "f1a2b3c4d5e6"
down_revision: str | Sequence[str] | None = "f3a7c9e1d4b2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "trip_locations",
        sa.Column("accuracy", sa.Numeric(8, 2), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("trip_locations", "accuracy")
