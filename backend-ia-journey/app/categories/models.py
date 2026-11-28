from sqlalchemy import Column, String, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.core.database.connection import Base
from app.core.models import BaseModelMixin, TenantMixin

class Category(BaseModelMixin,TenantMixin,Base):
    __tablename__ = "categories"

    name = Column(String(255), nullable=False)
    parent_id = Column(
        UUID(as_uuid=True),
        ForeignKey("categories.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    parent = relationship("Category", remote_side="Category.id", backref="children")

    __table_args__ = (
        UniqueConstraint("entreprise_id","name", name="uq_category_name_per_entreprise"),
    )