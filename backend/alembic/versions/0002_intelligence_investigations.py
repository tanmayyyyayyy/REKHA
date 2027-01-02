"""Add intelligence_investigations table for persistent REKHA 2.5+ investigations."""

from alembic import op
import sqlalchemy as sa

revision = "0002_intelligence_investigations"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "intelligence_investigations",
        sa.Column("investigation_id", sa.String(length=64), primary_key=True, nullable=False),
        sa.Column("transaction_id", sa.String(length=128), nullable=False),
        sa.Column("account_id", sa.String(length=128), nullable=True),
        sa.Column("payee_upi_id", sa.String(length=128), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("final_risk", sa.String(length=32), nullable=False),
        sa.Column("risk_score", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("recommended_action", sa.String(length=64), nullable=False),
        sa.Column("human_approval_required", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("ml_prediction", sa.JSON(), nullable=True),
        sa.Column("shap_explanations", sa.JSON(), nullable=True),
        sa.Column("graph_findings", sa.JSON(), nullable=True),
        sa.Column("investigation_metadata", sa.JSON(), nullable=True),
    )
    op.create_index("ix_intel_inv_transaction_id", "intelligence_investigations", ["transaction_id"])
    op.create_index("ix_intel_inv_account_id", "intelligence_investigations", ["account_id"])
    op.create_index("ix_intel_inv_payee_upi_id", "intelligence_investigations", ["payee_upi_id"])
    op.create_index("ix_intel_inv_created_at", "intelligence_investigations", ["created_at"])
    op.create_index("ix_intel_inv_final_risk", "intelligence_investigations", ["final_risk"])


def downgrade() -> None:
    op.drop_index("ix_intel_inv_final_risk", table_name="intelligence_investigations")
    op.drop_index("ix_intel_inv_created_at", table_name="intelligence_investigations")
    op.drop_index("ix_intel_inv_payee_upi_id", table_name="intelligence_investigations")
    op.drop_index("ix_intel_inv_account_id", table_name="intelligence_investigations")
    op.drop_index("ix_intel_inv_transaction_id", table_name="intelligence_investigations")
    op.drop_table("intelligence_investigations")

