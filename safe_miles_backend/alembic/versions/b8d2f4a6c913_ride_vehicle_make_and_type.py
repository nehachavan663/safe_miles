"""ride vehicle make and type

Revision ID: b8d2f4a6c913
Revises: 3f9a7c2d8e41
Create Date: 2026-11-30 12:00:00.000000

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = "b8d2f4a6c913"
down_revision: str | Sequence[str] | None = "3f9a7c2d8e41"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "rides",
        sa.Column("vehicle_make", sa.String(length=120), nullable=True),
    )
    op.add_column(
        "rides",
        sa.Column("vehicle_type", sa.String(length=32), nullable=True),
    )
    op.execute(
        "UPDATE rides SET "
        "vehicle_make = CASE "
        "WHEN vehicle_model LIKE 'Maruti Suzuki %' THEN 'Maruti Suzuki' "
        "WHEN vehicle_model LIKE 'Mercedes-Benz %' THEN 'Mercedes-Benz' "
        "ELSE split_part(vehicle_model, ' ', 1) END, "
        "vehicle_type = 'car' "
        "WHERE vehicle_model IS NOT NULL AND btrim(vehicle_model) <> ''"
    )
    op.execute("UPDATE rides SET vehicle_type = 'other' WHERE vehicle_type IS NULL")


def downgrade() -> None:
    op.drop_column("rides", "vehicle_type")
    op.drop_column("rides", "vehicle_make")
