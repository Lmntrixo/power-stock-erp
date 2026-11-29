from uuid import UUID
from decimal import Decimal
from datetime import datetime
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.products.product_repository import ProductRepository
from app.shop.shop_repository import ShopRepository
from app.stock_movements.models import StockMovement
from app.stock_movements.schema import (
    MANUAL_TYPES,
    MovementType,
    StockMovementCreate,
)
from app.stock_movements.stock_movement_repository import StockRepository


class StockService:
    """Seul point d'entree pour creer un StockMovement.
    Toute operation qui modifie le stock (achat, vente, transfert, ajustement)
    DOIT passer par create_movement()."""

    def __init__(self, db: Session):
        self.db = db
        self.repo = StockRepository(db)
        self.shop_repo = ShopRepository(db)
        self.product_repo = ProductRepository(db)

    def create_movement(
        self,
        entreprise_id: UUID,
        shop_id: UUID,
        product_id: UUID,
        movement_type: MovementType,
        quantity: Decimal,
        unit_cost: Decimal | None = None,
        reference_type: str | None = None,
        reference_id: UUID | None = None,
        reason: str | None = None,
        created_by: UUID | None = None,
        occurred_at: datetime | None = None,
    ) -> StockMovement:
        # --- Regles globales ---
        if quantity == 0:
            raise HTTPException(400, "La quantite doit etre non nulle")

        if self.shop_repo.get_by_id(shop_id, entreprise_id) is None:
            raise HTTPException(404, "Boutique introuvable")

        if self.product_repo.get_by_id(product_id, entreprise_id) is None:
            raise HTTPException(404, "Produit introuvable")

        # --- Regles specifiques au type ---
        if movement_type == MovementType.adjustment:
            if not reason:
                raise HTTPException(400, "Un ajustement necessite un motif (reason)")
        elif movement_type == MovementType.loss:
            if not reason:
                raise HTTPException(400, "Une perte necessite un motif (reason)")
            if quantity > 0:
                raise HTTPException(400, "Une perte doit avoir une quantite negative")
        elif movement_type == MovementType.customer_return:
            if not reference_type or not reference_id:
                raise HTTPException(400, "Un retour client necessite reference_type et reference_id")
            if quantity <= 0:
                raise HTTPException(400, "Un retour client doit avoir une quantite positive")
        elif movement_type == MovementType.supplier_return:
            if not reference_type or not reference_id:
                raise HTTPException(400, "Un retour fournisseur necessite reference_type et reference_id")
            if quantity >= 0:
                raise HTTPException(400, "Un retour fournisseur doit avoir une quantite negative")
        elif movement_type in {MovementType.purchase_receipt, MovementType.sale,
                                MovementType.transfer_in, MovementType.transfer_out}:
            # Types internes : reserves aux services Achats/Ventes/Transferts (Sprint 5-7)
            raise HTTPException(
                400,
                f"Le type '{movement_type.value}' ne peut pas etre cree manuellement. "
                "Utilisez l'API dediee (ventes, achats, transferts).",
            )

        data = {
            "entreprise_id": entreprise_id,
            "shop_id": shop_id,
            "product_id": product_id,
            "movement_type": movement_type.value,
            "quantity": quantity,
            "unit_cost": unit_cost,
            "reference_type": reference_type,
            "reference_id": reference_id,
            "reason": reason,
            "created_by": created_by,
        }
        if occurred_at is not None:
            data["occurred_at"] = occurred_at

        return self.repo.create(data)

    def get_stock(
        self,
        shop_id: UUID,
        entreprise_id: UUID,
        product_id: UUID | None = None,
    ) -> list[dict]:
        # Valide que la boutique existe
        if self.shop_repo.get_by_id(shop_id, entreprise_id) is None:
            raise HTTPException(404, "Boutique introuvable")

        rows = self.repo.get_stock_for_shop(shop_id, entreprise_id, product_id)
        for r in rows:
            r["is_low_stock"] = r["quantity"] < r["alert_threshold"]
        return rows

    def list_movements(self, entreprise_id: UUID, **filters):
        return self.repo.list_movements(entreprise_id, **filters)