from uuid import UUID
from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.purchase.models import Purchase, PurchaseItem


class PurchaseRepository:
    """Repository pur : uniquement du SQL.
    Les regles metier (transitions de statut, atomicite) sont dans le service."""

    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, purchase_id: UUID, entreprise_id: UUID) -> Purchase | None:
        return (
            self.db.query(Purchase)
            .filter(Purchase.id == purchase_id)
            .filter(Purchase.entreprise_id == entreprise_id)
            .filter(Purchase.deleted_at.is_(None))
            .first()
        )

    def list_all(
        self,
        entreprise_id: UUID,
        shop_id: UUID | None = None,
        supplier_id: UUID | None = None,
        status: str | None = None,
        skip: int = 0,
        limit: int = 100,
    ) -> list[Purchase]:
        query = (
            self.db.query(Purchase)
            .filter(Purchase.entreprise_id == entreprise_id)
            .filter(Purchase.deleted_at.is_(None))
        )
        if shop_id is not None:
            query = query.filter(Purchase.shop_id == shop_id)
        if supplier_id is not None:
            query = query.filter(Purchase.supplier_id == supplier_id)
        if status is not None:
            query = query.filter(Purchase.status == status)
        return (
            query.order_by(Purchase.created_at.desc())
            .offset(skip)
            .limit(limit)
            .all()
        )

    def save(self, purchase: Purchase) -> Purchase:
        """Sauvegarde l'objet (utilise pour les changements de statut).
        Le caller est responsable du commit final (atomicite)."""
        self.db.flush()
        return purchase