"""Add ml_monitoring_events table for persistent REKHA 3.3 observability."""

from alembic import op
import sqlalchemy as sa

revision = "0003_ml_monitoring_events"
down_revision = "0002_intelligence_investigations"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "ml_monitoring_events",
        sa.Column("event_id", sa.String(length=64), primary_key=True, nullable=False),
        sa.Column("event_type", sa.String(length=32), nullable=False),
        sa.Column("risk_level", sa.String(length=32), nullable=False, server_default="UNKNOWN"),
        sa.Column("recommended_action", sa.String(length=64), nullable=True),
        sa.Column("latency_ms", sa.Float(), nullable=False, server_default="0"),
        sa.Column("model_version", sa.String(length=64), nullable=False, server_default="paysim_xgb_v1"),
        sa.Column("human_approval_required", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("success", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_ml_mon_event_type", "ml_monitoring_events", ["event_type"])
    op.create_index("ix_ml_mon_risk_level", "ml_monitoring_events", ["risk_level"])
    op.create_index("ix_ml_mon_created_at", "ml_monitoring_events", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_ml_mon_created_at", table_name="ml_monitoring_events")
    op.drop_index("ix_ml_mon_risk_level", table_name="ml_monitoring_events")
    op.drop_index("ix_ml_mon_event_type", table_name="ml_monitoring_events")
    op.drop_table("ml_monitoring_events")

