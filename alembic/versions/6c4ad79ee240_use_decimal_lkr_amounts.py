"""Store LKR rates and totals to two decimal places."""

from alembic import op
import sqlalchemy as sa

revision = "6c4ad79ee240"
down_revision = "c25eaf839111"
branch_labels = None
depends_on = None

AMOUNTS = (
    ("vehicles", "price_per_day"),
    ("bookings", "price_per_day"),
    ("bookings", "total_amount"),
)


def upgrade():
    for table, column in AMOUNTS:
        op.alter_column(table, column, existing_type=sa.Float(),
                        type_=sa.Numeric(14, 2), existing_nullable=False)


def downgrade():
    for table, column in reversed(AMOUNTS):
        op.alter_column(table, column, existing_type=sa.Numeric(14, 2),
                        type_=sa.Float(), existing_nullable=False)
