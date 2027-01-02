"""Preserve paise precision for saved payment assessments."""

from alembic import op
import sqlalchemy as sa


revision = "0003_payment_check_amount_minor"
down_revision = "0002_financial_profiles"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "payment_checks" not in inspector.get_table_names():
        # The application previously created this table with create_all(),
        # but the migration chain did not create it. Make clean migrations
        # reproducible without changing existing databases.
        op.create_table(
            "payment_checks",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("check_id", sa.String(length=32), nullable=False, unique=True),
            sa.Column("payee_upi_id", sa.String(length=128), nullable=False),
            sa.Column("amount", sa.Integer(), nullable=False),
            sa.Column("transaction_type", sa.String(length=32), nullable=False),
            sa.Column("risk_score", sa.Integer(), nullable=False),
            sa.Column("risk_level", sa.String(length=16), nullable=False),
            sa.Column("dont_pay_yet", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("explanation", sa.String(length=512), nullable=False),
            sa.Column("guardian_asked", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("guardian_reply", sa.JSON(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        inspector = sa.inspect(bind)
    columns = {column["name"] for column in inspector.get_columns("payment_checks")}
    if "amount_minor" not in columns:
        op.add_column("payment_checks", sa.Column("amount_minor", sa.Integer(), nullable=True))
    op.execute("UPDATE payment_checks SET amount_minor = amount * 100 WHERE amount_minor IS NULL")


def downgrade() -> None:
    op.drop_column("payment_checks", "amount_minor")
