from sqlalchemy import Column, String, Numeric, DateTime, ForeignKey, UniqueConstraint, Boolean
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from app.core.database.connection import Base
from app.core.models import BaseModelMixin, TenantMixin

class Quote(BaseModelMixin, TenantMixin, Base):
    __tablename__ = "quotes"

    shop_id = Column(UUID(as_uuid=True), ForeignKey("shops.id", ondelete="RESTRICT"), nullable=False, index=True)
    customer_id = Column(UUID(as_uuid=True), ForeignKey("customers.id", ondelete="SET NULL"), nullable=True)
    customer_name = Column(String(255), nullable=True) # Pour un client occasionnel
    
    quote_number = Column(String(50), nullable=False, index=True)
    status = Column(String(20), nullable=False, default="draft") # draft, sent, accepted, expired, converted
    valid_until = Column(DateTime(timezone=True), nullable=True)
    
    total_amount = Column(Numeric(12, 2), nullable=False, default=0)
    
    # Lien si converti en vente
    converted_order_id = Column(UUID(as_uuid=True), ForeignKey("sales_orders.id", ondelete="SET NULL"), nullable=True)
    created_by = Column(UUID(as_uuid=True), ForeignKey("app_users.id", ondelete="SET NULL"), nullable=True)

    items = relationship("QuoteItem", back_populates="quote", cascade="all, delete-orphan", lazy="selectin")
    __table_args__ = (UniqueConstraint("shop_id", "quote_number", name="uq_quote_number_per_shop"),)

class QuoteItem(BaseModelMixin, TenantMixin, Base):
    __tablename__ = "quote_items"

    quote_id = Column(UUID(as_uuid=True), ForeignKey("quotes.id", ondelete="CASCADE"), nullable=False)
    product_id = Column(UUID(as_uuid=True), ForeignKey("products.id", ondelete="SET NULL"), nullable=True)
    
    label = Column(String(255), nullable=False) # Nom du produit ou texte libre
    quantity = Column(Numeric(12, 3), nullable=False)
    unit_price = Column(Numeric(12, 2), nullable=False)
    line_total = Column(Numeric(12, 2), nullable=False)

    quote = relationship("Quote", back_populates="items")