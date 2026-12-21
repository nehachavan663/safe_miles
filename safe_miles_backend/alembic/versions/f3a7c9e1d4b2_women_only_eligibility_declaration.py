"""women-only eligibility declaration acceptance

Revision ID: f3a7c9e1d4b2
Revises: d4e6f8a1c203
Create Date: 2026-12-06 23:00:00.000000

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = "f3a7c9e1d4b2"
down_revision: str | Sequence[str] | None = "d4e6f8a1c203"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("eligibility_declaration_version", sa.String(length=32), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("eligibility_declaration_accepted_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("users", "eligibility_declaration_accepted_at")
    op.drop_column("users", "eligibility_declaration_version")
