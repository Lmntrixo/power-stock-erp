from sqlalchemy import Column, String, Numeric, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func
from app.core.database.connection import Base
from app.core.models import BaseModelMixin, TenantMixin


class Expense(BaseModelMixin, TenantMixin, Base):
    __tablename__ = "expenses"

    shop_id = Column(UUID(as_uuid=True), ForeignKey("shops.id", ondelete="RESTRICT"), nullable=False, index=True)
    category = Column(String(50), nullable=False) # rent, transport, salary, other
    amount = Column(Numeric(12, 2), nullable=False)
    note = Column(String(500), nullable=True)
    spent_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    created_by = Column(UUID(as_uuid=True), ForeignKey("app_users.id", ondelete="SET NULL"), nullable=True)