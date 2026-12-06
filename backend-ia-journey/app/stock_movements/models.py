from sqlalchemy import Column, String, Numeric, DateTime, ForeignKey, Index
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func

from app.core.database.connection import Base
from app.core.models import BaseModelMixin, TenantMixin


class StockMovement(BaseModelMixin, TenantMixin, Base):
    __tablename__ = "stock_movements"

    shop_id = Column(
        UUID(as_uuid=True),
        ForeignKey("shops.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    product_id = Column(
        UUID(as_uuid=True),
        ForeignKey("products.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    movement_type = Column(String(50), nullable=False)
    quantity = Column(Numeric(12, 3), nullable=False)        # signé : + entrée, - sortie
    unit_cost = Column(Numeric(12, 2), nullable=True)
    reference_type = Column(String(50), nullable=True)       # "sales_order", "purchase", etc.
    reference_id = Column(UUID(as_uuid=True), nullable=True)
    reason = Column(String(500), nullable=True)
    created_by = Column(
        UUID(as_uuid=True),
        ForeignKey("app_users.id", ondelete="SET NULL"),
        nullable=True,
    )
    occurred_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    # Attribut non-persisté : rempli manuellement par le repository
    # pour afficher "SO-2026-0006" au lieu de l'UUID dans le journal
    reference_number = None

    __table_args__ = (
        Index(
            "ix_stock_movements_shop_product_occurred",
            "shop_id", "product_id", "occurred_at",
        ),
    )