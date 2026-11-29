"""phase 1 authentication fields

Revision ID: 9c4e2a7b1d30
Revises: 31233b97e808
Create Date: 2026-11-24 20:00:00.000000

"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "9c4e2a7b1d30"
down_revision: str | Sequence[str] | None = "31233b97e808"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column(
        "users",
        "hashed_password",
        new_column_name="password_hash",
    )

    op.add_column("users", sa.Column("username", sa.String(length=30), nullable=True))
    op.add_column(
        "users",
        sa.Column(
            "verification_status",
            sa.String(length=32),
            server_default="not_started",
            nullable=False,
        ),
    )

    # Backfill usernames for any pre-existing accounts before enforcing NOT NULL.
    op.execute(
        """
        UPDATE users
        SET username = lower(split_part(email, '@', 1)) || '_' || substr(id::text, 1, 8)
        WHERE username IS NULL
        """
    )

    op.alter_column("users", "username", nullable=False)
    op.create_index("ix_users_username", "users", ["username"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_users_username", table_name="users")
    op.drop_column("users", "verification_status")
    op.drop_column("users", "username")
    op.alter_column(
        "users",
        "password_hash",
        new_column_name="hashed_password",
    )
