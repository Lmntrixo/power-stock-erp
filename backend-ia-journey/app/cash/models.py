import enum
from sqlalchemy import Column, String, Numeric, DateTime, Enum, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from app.core.database.connection import Base
from app.core.models import BaseModelMixin, TenantMixin

class CashSessionStatus(str, enum.Enum):
    open = "open"
    closed = "closed"

class CashSession(BaseModelMixin, TenantMixin, Base):
    __tablename__ = "cash_sessions"

    shop_id = Column(UUID(as_uuid=True), ForeignKey("shops.id", ondelete="RESTRICT"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("app_users.id", ondelete="SET NULL"), nullable=True)
    
    status = Column(Enum(CashSessionStatus, name="cash_session_status"), default=CashSessionStatus.open, nullable=False)
    
    opened_at = Column(DateTime(timezone=True), nullable=False)
    closed_at = Column(DateTime(timezone=True), nullable=True)
    
    initial_amount = Column(Numeric(12, 2), nullable=False, default=0) # Fond de caisse
    expected_amount = Column(Numeric(12, 2), nullable=False, default=0) # Calculé
    counted_amount = Column(Numeric(12, 2), nullable=True) # Saisi par le caissier
    variance = Column(Numeric(12, 2), nullable=True) # Écart (counted - expected)
    
    notes = Column(String(500), nullable=True)