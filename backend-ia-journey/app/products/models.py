from sqlalchemy import Column, String, Numeric, Boolean, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.core.database.connection import Base
from app.core.models import BaseModelMixin, TenantMixin


class Product(BaseModelMixin, TenantMixin, Base):
    __tablename__ = "products"

    name = Column(String(255), nullable=False)
    sku = Column(String(100), nullable=False, index=True)
    barcode = Column(String(100), nullable=True)
    unit = Column(String(50), nullable=False)
    sale_price = Column(Numeric(12, 2), nullable=False)
    purchase_price = Column(Numeric(12, 2), nullable=False, default=0)
    alert_threshold = Column(Numeric(12, 3), nullable=False, default=0)
    description = Column(String, nullable=True)
    image_url = Column(String(500), nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)

    category_id = Column(
        UUID(as_uuid=True),
        ForeignKey("categories.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    category = relationship("Category", backref="products")

    __table_args__ = (
        UniqueConstraint("entreprise_id", "sku", name="uq_product_sku_per_enterprise"),
    )