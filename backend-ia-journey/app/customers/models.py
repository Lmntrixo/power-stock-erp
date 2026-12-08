from sqlalchemy import Column, String, Boolean, Numeric

from app.core.database.connection import Base
from app.core.models import BaseModelMixin, TenantMixin


class Customer(BaseModelMixin, TenantMixin, Base):
    __tablename__ = "customers"

    name = Column(String(255), nullable=False)
    phone = Column(String(50), nullable=True)
    email = Column(String(255), nullable=True)
    address = Column(String(500), nullable=True)
    niu = Column(String(50), nullable=True)      # NIU entreprise cliente
    #is_business = Column(Boolean, default=False) 
    is_business = Column(Boolean, nullable=False, default=False, server_default="false")# B2B vs B2C
    credit_limit = Column(Numeric(12, 2), nullable=True)   # limite de crédit autorisée
    is_active = Column(Boolean, nullable=False, default=True)