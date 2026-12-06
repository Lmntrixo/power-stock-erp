from uuid import UUID
from datetime import datetime
from sqlalchemy import func, and_
from sqlalchemy.orm import Session

from app.products.models import Product
from app.stock_movements.models import StockMovement


class StockRepository:
    def __init__(self, db: Session):
        self.db = db

    def create(self, data: dict, commit: bool =True) -> StockMovement:
       
        """INSERT un mouvement de stock.
    
        Args:
        data: dict des champs du mouvement
        commit: 
            - True (défaut) : commit immédiat (cas normal, route publique)
            - False : flush seulement (transaction parente, ex: PurchaseService.receive)
              → le caller fait le commit final
    
        ANALOGIE :
        commit=True  → "paie cette facture tout de suite"
        commit=False → "garde la facture prête, je te dis quand payer"
        """

        movement = StockMovement(**data)
        self.db.add(movement)
        if commit:
            self.db.commit()
            self.db.refresh(movement) #refresh sur le commit
        else:
            self.db.flush()
            # pas de refresh en mode transaction : les colonnes server_default
            # (comme occurred_at = now()) ne sont pas encore résolues côté session 
        return movement

    def list_movements(
        self,
        entreprise_id: UUID,
        shop_id: UUID | None = None,
        product_id: UUID | None = None,
        movement_type: str | None = None,
        from_date: datetime | None = None,
        to_date: datetime | None = None,
        skip: int = 0,
        limit: int = 100,
    ) -> tuple[list[StockMovement], int]:
        query = (
            self.db.query(StockMovement)
            .filter(StockMovement.entreprise_id == entreprise_id)
            .filter(StockMovement.deleted_at.is_(None))
        )
        if shop_id is not None:
            query = query.filter(StockMovement.shop_id == shop_id)
        if product_id is not None:
            query = query.filter(StockMovement.product_id == product_id)
        if movement_type is not None:
            query = query.filter(StockMovement.movement_type == movement_type)
        if from_date is not None:
            query = query.filter(StockMovement.occurred_at >= from_date)
        if to_date is not None:
            query = query.filter(StockMovement.occurred_at <= to_date)
        total = query.count()
        items = (
            query.order_by(StockMovement.occurred_at.desc())
            .offset(skip)
            .limit(limit)
            .all()
        )
        self._enrich_references(items)
        return items, total

    

    def get_stock_for_shop(
        self,
        shop_id: UUID,
        entreprise_id: UUID,
        product_id: UUID | None = None,
    ) -> list[dict]:
        """Retourne [{product_id, product_name, sku, unit, quantity, alert_threshold}]"""
        query = (
            self.db.query(
                Product.id.label("product_id"),
                Product.name.label("product_name"),
                Product.sku.label("sku"),
                Product.unit.label("unit"),
                Product.alert_threshold.label("alert_threshold"),
                func.coalesce(func.sum(StockMovement.quantity), 0).label("quantity"),
            )
            .join(StockMovement, StockMovement.product_id == Product.id)
            .filter(StockMovement.shop_id == shop_id)
            .filter(StockMovement.entreprise_id == entreprise_id)
            .filter(StockMovement.deleted_at.is_(None))
            .filter(Product.deleted_at.is_(None))
        )
        if product_id is not None:
            query = query.filter(Product.id == product_id)
        rows = query.group_by(
            Product.id, Product.name, Product.sku, Product.unit, Product.alert_threshold
        ).all()
        return [dict(r._mapping) for r in rows]

    def _enrich_references(self, movements: list) -> None:
        """
        Pour chaque mouvement, remplit `reference_number` avec le numéro
        lisible (SO-2026-0006 pour une vente, FACT-001 pour un achat).
        Fait 2 requêtes max, pas de N+1.
        """
        from app.sales.models import SalesOrder
        from app.purchase.models import Purchase

        sale_ids = [m.reference_id for m in movements
                    if m.reference_type == "sales_order" and m.reference_id]
        purchase_ids = [m.reference_id for m in movements
                        if m.reference_type == "purchase" and m.reference_id]

        sale_map = {}
        if sale_ids:
            rows = (self.db.query(SalesOrder.id, SalesOrder.order_number)
                    .filter(SalesOrder.id.in_(sale_ids)).all())
            sale_map = {str(r.id): r.order_number for r in rows}

        purchase_map = {}
        if purchase_ids:
            rows = (self.db.query(Purchase.id, Purchase.reference)
                    .filter(Purchase.id.in_(purchase_ids)).all())
            purchase_map = {str(r.id): (r.reference or str(r.id)[:8]) for r in rows}

        for m in movements:
            rid = str(m.reference_id) if m.reference_id else None
            if m.reference_type == "sales_order" and rid:
                m.reference_number = sale_map.get(rid)
            elif m.reference_type == "purchase" and rid:
                m.reference_number = purchase_map.get(rid) 