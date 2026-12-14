from uuid import UUID
from sqlalchemy import func
from sqlalchemy.orm import Session
from decimal import Decimal

from sqlalchemy.orm import selectinload

from app.sales.models import Payment, SalesOrder, OrderItem


class SalesRepository:
    """Repository pur : SQL seulement. Pas de regle metier."""

    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, order_id: UUID, entreprise_id: UUID) -> SalesOrder | None:
        return (
            self.db.query(SalesOrder)
            .options(
            selectinload(SalesOrder.items).selectinload(OrderItem.product),  # ← AJOUTER
            selectinload(SalesOrder.payments),
        )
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
            """
            Incrément atomique via PostgreSQL ON CONFLICT.
            Deux ventes concurrentes sur la même boutique ne peuvent plus
            obtenir le même numéro.
            """
            from sqlalchemy import text
            from datetime import datetime, timezone

            year = datetime.now(timezone.utc).year

            value = self.db.execute(
                text("""
                    INSERT INTO shop_counters (shop_id, name, value)
                    VALUES (:shop_id, 'order_number', 1)
                    ON CONFLICT (shop_id, name)
                    DO UPDATE SET value = shop_counters.value + 1
                    RETURNING value
                """),
                {"shop_id": shop_id},
            ).scalar()

            return f"SO-{year}-{value:04d}"

##methode pou gerer le payement

    def add_payment(self, order_id: UUID, entreprise_id: UUID, data: dict) -> Payment:
        """INSERT un paiement sur une vente.
        
        Commit immediat : un paiement est une entite independante,
        pas de transaction parente (contrairement a SalesService.confirm
        ou PurchaseService.receive qui doivent etre atomiques).
        """
        from app.sales.models import Payment
        payment = Payment(
            entreprise_id=entreprise_id,
            order_id=order_id,
            **data,
        )
        self.db.add(payment)
        self.db.commit()
        self.db.refresh(payment)
        return payment


    def sum_confirmed_payments(self, order_id: UUID) -> Decimal:
        """Somme des paiements confirmes pour une vente.
        
        Seuls les paiements 'confirmed' comptent. 'pending' et 'failed'
        sont exclus : un MoMo en attente n'est pas encore de l'argent recu.
        """
        from decimal import Decimal
        from app.sales.models import Payment
        total = (
            self.db.query(func.coalesce(func.sum(Payment.amount), 0))
            .filter(Payment.order_id == order_id)
            .filter(Payment.status == "confirmed")
            .scalar()
        )
        return Decimal(str(total)) if total is not None else Decimal("0")