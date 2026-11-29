from uuid import UUID
from datetime import datetime
from decimal import Decimal
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session

from app.core.database.dependancies import get_db, get_current_entreprise, require_roles
from app.stock_movements.schema import (
    MANUAL_TYPES,
    MovementType,
    StockMovementCreate,
    StockMovementResponse,
    StockLine,
)
from app.stock_movements.stock_movement_services import StockService
from app.users.model import APPUser
from app.users.schema import RoleEnum


router = APIRouter(tags=["stock"])


@router.post("/stock-movements", response_model=StockMovementResponse, status_code=201)
def create_stock_movement(
    data: StockMovementCreate,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):

    # === VALIDATION HTTP (pas metier) : types autorises en public ===
    # PurchaseService, SalesService, TransferService appellent
    # StockService.create_movement EN INTERNE et peuvent utiliser
    # purchase_receipt, sale, transfer_in, transfer_out.
    # Mais l'API PUBLIQUE n'accepte QUE les types manuels.
    if data.movement_type not in MANUAL_TYPES:
        raise HTTPException(
            400,
            f"Le type '{data.movement_type.value}' ne peut pas etre cree manuellement. "
            "Utilisez l'API dediee (ventes, achats, transferts).",
        )

    return StockService(db).create_movement(
        entreprise_id=entreprise_id,
        shop_id=data.shop_id,
        product_id=data.product_id,
        movement_type=data.movement_type,
        quantity=data.quantity,
        unit_cost=data.unit_cost,
        reference_type=data.reference_type,
        reference_id=data.reference_id,
        reason=data.reason,
        created_by=current_user.id,
    )


@router.get("/stock", response_model=list[StockLine], status_code=200)
def get_stock(
    shop_id: UUID = Query(..., description="Boutique (obligatoire)"),
    product_id: UUID | None = Query(None, description="Filtre produit (optionnel)"),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager, RoleEnum.cashier)),
    db: Session = Depends(get_db),
):
    return StockService(db).get_stock(shop_id, entreprise_id, product_id)


@router.get("/stock-movements", response_model=list[StockMovementResponse], status_code=200)
def list_stock_movements(
    shop_id: UUID | None = Query(None),
    product_id: UUID | None = Query(None),
    movement_type: MovementType | None = Query(None),
    from_date: datetime | None = Query(None),
    to_date: datetime | None = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager, RoleEnum.cashier)),
    db: Session = Depends(get_db),
):
    items, _ = StockService(db).list_movements(
        entreprise_id,
        shop_id=shop_id,
        product_id=product_id,
        movement_type=movement_type.value if movement_type else None,
        from_date=from_date,
        to_date=to_date,
        skip=skip,
        limit=limit,
    )
    return items