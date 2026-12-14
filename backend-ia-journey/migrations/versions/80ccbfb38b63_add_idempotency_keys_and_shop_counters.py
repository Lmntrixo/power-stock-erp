"""add idempotency_keys and shop_counters

Revision ID: 80ccbfb38b63
Revises: 2f7fab08b5ea
Create Date: 2026-12-14 20:47:02.073457

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '80ccbfb38b63'
down_revision: Union[str, Sequence[str], None] = '2f7fab08b5ea'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # 1. Table idempotency_keys
    op.create_table(
        'idempotency_keys',
        sa.Column('key', sa.String(length=255), nullable=False),
        sa.Column('endpoint', sa.String(length=255), nullable=False),
        sa.Column('response_body', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('deleted_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('entreprise_id', sa.UUID(), nullable=False),
        sa.ForeignKeyConstraint(['entreprise_id'], ['entreprises.id'], ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('entreprise_id', 'key', 'endpoint', name='uq_idempotency_key'),
    )
    op.create_index(op.f('ix_idempotency_keys_deleted_at'), 'idempotency_keys', ['deleted_at'], unique=False)
    op.create_index(op.f('ix_idempotency_keys_entreprise_id'), 'idempotency_keys', ['entreprise_id'], unique=False)
    op.create_index(op.f('ix_idempotency_keys_key'), 'idempotency_keys', ['key'], unique=False)

    # 2. Table shop_counters
    op.create_table(
        'shop_counters',
        sa.Column('shop_id', sa.UUID(), nullable=False),
        sa.Column('name', sa.String(length=50), nullable=False),
        sa.Column('value', sa.Integer(), nullable=False, server_default='0'),
        sa.ForeignKeyConstraint(['shop_id'], ['shops.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('shop_id', 'name'),
    )

    # 3. Backfill — DOIT venir APRÈS les create_table
    op.execute("""
        INSERT INTO shop_counters (shop_id, name, value)
        SELECT
            shop_id,
            'order_number',
            COALESCE(
                MAX(CAST(SUBSTRING(order_number FROM '[0-9]+$') AS INTEGER)),
                0
            )
        FROM sales_orders
        WHERE order_number IS NOT NULL
        GROUP BY shop_id
        ON CONFLICT (shop_id, name) DO NOTHING
    """)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table('shop_counters')
    op.drop_index(op.f('ix_idempotency_keys_key'), table_name='idempotency_keys')
    op.drop_index(op.f('ix_idempotency_keys_entreprise_id'), table_name='idempotency_keys')
    op.drop_index(op.f('ix_idempotency_keys_deleted_at'), table_name='idempotency_keys')
    op.drop_table('idempotency_keys')