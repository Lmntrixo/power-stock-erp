"""Remove legacy inventory modules.

Revision ID: 0a1f2c3d4e5f
Revises: e9b40d63c8bd
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "0a1f2c3d4e5f"
down_revision: Union[str, Sequence[str], None] = "c7ee783f5929"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


TABLES_TO_DROP = (
    "orders_items",
    "orders",
    "purchase_items",
    "purchases",
    "stock_movements",
    "products",
    "categories",
    "suppliers",
    "customers",
)


def upgrade() -> None:
    existing_tables = set(sa.inspect(op.get_bind()).get_table_names())
    for table_name in TABLES_TO_DROP:
        if table_name in existing_tables:
            op.drop_table(table_name)


def downgrade() -> None:
    raise RuntimeError(
        "This migration drops legacy tables and their data; restore a database "
        "backup before downgrading."
    )
