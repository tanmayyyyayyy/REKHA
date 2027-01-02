"""Store consented scan indicator metadata without source content."""

from alembic import op
import sqlalchemy as sa


revision = "0004_scam_scan_evidence"
down_revision = "0003_payment_check_amount_minor"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "scam_scan_evidence",
        sa.Column("scan_id", sa.String(length=36), nullable=False),
        sa.Column("owner_uid", sa.String(length=64), nullable=False),
        sa.Column("input_type", sa.String(length=24), nullable=False),
        sa.Column("indicators", sa.JSON(), nullable=False),
        sa.Column("source", sa.String(length=32), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("scan_id"),
    )
    op.create_index("ix_scam_scan_evidence_owner_uid", "scam_scan_evidence", ["owner_uid"])


def downgrade() -> None:
    op.drop_index("ix_scam_scan_evidence_owner_uid", table_name="scam_scan_evidence")
    op.drop_table("scam_scan_evidence")
