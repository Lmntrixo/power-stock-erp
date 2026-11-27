from sqlalchemy import UniqueConstraint, UUID, ForeignKey, Boolean, String, Enum, Column, func, DateTime
from app.core.database.connection import Base
from app.core.models import BaseModelMixin, TenantMixin
from app.users.schema import RoleEnum


class APPUser(BaseModelMixin, TenantMixin, Base):
    __tablename__ = "app_users"
    name = Column(String(255), nullable=False)
    email = Column(String(255), nullable=True, unique=True)
    phone = Column(String(255), nullable=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(Enum(RoleEnum), nullable=False)
    is_active = Column(Boolean, nullable=False, default=True)
    is_login_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class UserShop(BaseModelMixin, TenantMixin, Base):
    __tablename__ = "user_shops"
    user_id = Column(UUID(as_uuid=True), ForeignKey("app_users.id", ondelete="CASCADE"), nullable=False)
    shop_id = Column(UUID(as_uuid=True), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)

    __table_args__ = (UniqueConstraint("user_id","shop_id",name="uq_user_shop"),)