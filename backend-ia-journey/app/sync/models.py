from sqlalchemy import Column, String, Integer, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID, JSONB
from app.core.database.connection import Base
from app.core.models import BaseModelMixin, TenantMixin


class IdempotencyKey(BaseModelMixin, TenantMixin, Base):
    """
    Stocke les réponses des requêtes POST critiques, indexées par
    (entreprise_id, key, endpoint). Un retry avec le même header
    `Idempotency-Key` renvoie la réponse originale au lieu de recréer.
    """
    __tablename__ = "idempotency_keys"

    key = Column(String(255), nullable=False, index=True)
    endpoint = Column(String(255), nullable=False)
    response_body = Column(JSONB, nullable=False)

    __table_args__ = (
        UniqueConstraint("entreprise_id", "key", "endpoint", name="uq_idempotency_key"),
    )


class ShopCounter(Base):
    """
    Compteurs séquentiels atomiques par boutique (ex: numéro de vente SO-YYYY-NNNN).
    Remplace le `count() + 1` qui avait une race condition.
    """
    __tablename__ = "shop_counters"

    shop_id = Column(
        UUID(as_uuid=True),
        ForeignKey("shops.id", ondelete="CASCADE"),
        primary_key=True,
    )
    name = Column(String(50), primary_key=True)
    value = Column(Integer, nullable=False, default=0)