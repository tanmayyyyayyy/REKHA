"""Versioned customer financial profile summaries."""

from alembic import op
import sqlalchemy as sa


revision = "0002_financial_profiles"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "financial_profiles",
        sa.Column("profile_id", sa.String(length=36), primary_key=True),
        sa.Column("owner_uid", sa.String(length=64), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("schema_version", sa.String(length=16), nullable=False, server_default="1.0"),
        sa.Column("summary", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("owner_uid", "version", name="uq_financial_profile_owner_version"),
    )
    op.create_index("ix_financial_profiles_owner_uid", "financial_profiles", ["owner_uid"])


def downgrade() -> None:
    op.drop_index("ix_financial_profiles_owner_uid", table_name="financial_profiles")
    op.drop_table("financial_profiles")
