from uuid import UUID
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.sales.models import SalesOrder, OrderItem


class SalesRepository:
    """Repository pur : SQL seulement. Pas de regle metier."""

    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, order_id: UUID, entreprise_id: UUID) -> SalesOrder | None:
        return (
            self.db.query(SalesOrder)
            .filter(SalesOrder.id == order_id)
            .filter(SalesOrder.entreprise_id == entreprise_id)
            .filter(SalesOrder.deleted_at.is_(None))
            .first()
        )

    def list_all(
        self,
        entreprise_id: UUID,
        shop_id: UUID | None = None,
        customer_id: UUID | None = None,
        status: str | None = None,
        skip: int = 0,
        limit: int = 100,
    ) -> list[SalesOrder]:
        query = (
            self.db.query(SalesOrder)
            .filter(SalesOrder.entreprise_id == entreprise_id)
            .filter(SalesOrder.deleted_at.is_(None))
        )
        if shop_id is not None:
            query = query.filter(SalesOrder.shop_id == shop_id)
        if customer_id is not None:
            query = query.filter(SalesOrder.customer_id == customer_id)
        if status is not None:
            query = query.filter(SalesOrder.status == status)
        return (
            query.order_by(SalesOrder.created_at.desc())
            .offset(skip)
            .limit(limit)
            .all()
        )

    def next_order_number(self, shop_id: UUID, entreprise_id: UUID) -> str:
        """Genere le prochain numero de vente pour cette boutique.
        
        Format : SO-{YYYY}-{NNNN} (ex: SO-2026-0001)
        
        ATTENTION : cette methode a une race condition si deux ventes
        sont creees simultanement dans la meme shop. Pour un MVP c'est
        acceptable. Pour la prod, il faudra :
          - soit un advisory lock PostgreSQL (SELECT ... FOR UPDATE)
          - soit une sequence par shop dans une table dediee
        Voir NOTES.md -- dette Sprint 6.
        """
        from datetime import datetime, timezone
        year = datetime.now(timezone.utc).year
        count = (
            self.db.query(func.count(SalesOrder.id))
            .filter(SalesOrder.shop_id == shop_id)
            .filter(SalesOrder.entreprise_id == entreprise_id)
            .scalar()
        ) or 0
        return f"SO-{year}-{(count + 1):04d}"