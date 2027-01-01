"""Preserve paise precision for saved payment assessments."""

from alembic import op
import sqlalchemy as sa


revision = "0003_payment_check_amount_minor"
down_revision = "0002_financial_profiles"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("payment_checks", sa.Column("amount_minor", sa.Integer(), nullable=True))
    op.execute("UPDATE payment_checks SET amount_minor = amount * 100 WHERE amount_minor IS NULL")


def downgrade() -> None:
    op.drop_column("payment_checks", "amount_minor")
