"""phase3 delivery hardening

Revision ID: 3f9a7c2d8e41
Revises: 27615b5c3ad1
Create Date: 2026-11-29 23:40:00.000000

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = "3f9a7c2d8e41"
down_revision: str | Sequence[str] | None = "27615b5c3ad1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "emergency_alerts", sa.Column("location_recorded_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column(
        "emergency_alerts", sa.Column("location_accuracy", sa.Numeric(8, 2), nullable=True)
    )
    op.add_column(
        "emergency_alerts", sa.Column("idempotency_key", sa.String(length=120), nullable=True)
    )
    op.create_index(
        op.f("ix_emergency_alerts_idempotency_key"),
        "emergency_alerts",
        ["idempotency_key"],
        unique=True,
    )
    op.add_column(
        "emergency_alert_deliveries",
        sa.Column("destination_key", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "emergency_alert_deliveries",
        sa.Column("contact_name", sa.String(length=120), nullable=True),
    )
    op.create_unique_constraint(
        "uq_delivery_alert_channel_destination",
        "emergency_alert_deliveries",
        ["emergency_alert_id", "channel", "destination_key"],
    )
    op.create_table(
        "emergency_webhook_events",
        sa.Column("provider", sa.String(length=30), nullable=False),
        sa.Column("event_id", sa.String(length=120), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("id", sa.UUID(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("provider", "event_id", name="uq_webhook_provider_event"),
    )
    op.create_table(
        "admin_audit_logs",
        sa.Column("admin_user_id", sa.UUID(), nullable=True),
        sa.Column("action", sa.String(length=80), nullable=False),
        sa.Column("target_type", sa.String(length=60), nullable=False),
        sa.Column("target_id", sa.String(length=120), nullable=False),
        sa.Column("detail", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("id", sa.UUID(), nullable=False),
        sa.ForeignKeyConstraint(["admin_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_admin_audit_logs_admin_user_id"),
        "admin_audit_logs",
        ["admin_user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_admin_audit_logs_admin_user_id"), table_name="admin_audit_logs")
    op.drop_table("admin_audit_logs")
    op.drop_table("emergency_webhook_events")
    op.drop_constraint(
        "uq_delivery_alert_channel_destination",
        "emergency_alert_deliveries",
        type_="unique",
    )
    op.drop_column("emergency_alert_deliveries", "contact_name")
    op.drop_column("emergency_alert_deliveries", "destination_key")
    op.drop_index(
        op.f("ix_emergency_alerts_idempotency_key"), table_name="emergency_alerts"
    )
    op.drop_column("emergency_alerts", "idempotency_key")
    op.drop_column("emergency_alerts", "location_accuracy")
    op.drop_column("emergency_alerts", "location_recorded_at")
