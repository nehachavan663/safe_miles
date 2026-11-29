"""hide cancelled rides from owner history

Revision ID: a2f6c1d8e430
Revises: 18741c593375
Create Date: 2026-11-26 20:55:00.000000

"""
from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'a2f6c1d8e430'
down_revision: str | Sequence[str] | None = '18741c593375'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        'rides',
        sa.Column('hidden_from_owner_at', sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column('rides', 'hidden_from_owner_at')
