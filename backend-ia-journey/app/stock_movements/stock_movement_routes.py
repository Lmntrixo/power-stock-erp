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

from fastapi.responses import PlainTextResponse
import csv
import io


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


@router.get("/stock-alerts")
def get_stock_alerts(
    shop_id: UUID = Query(..., description="Boutique"),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager, RoleEnum.cashier)),
    db: Session = Depends(get_db),
):
    """Retourne les produits dont le stock est sous le seuil d'alerte."""
    from sqlalchemy import func
    from app.products.models import Product
    from app.stock_movements.models import StockMovement

    # Sous-requete : somme des mouvements par produit pour cette boutique
    stock_subq = (
        db.query(
            StockMovement.product_id,
            func.sum(StockMovement.quantity).label("stock"),
        )
        .filter(StockMovement.shop_id == shop_id)
        .filter(StockMovement.entreprise_id == entreprise_id)
        .filter(StockMovement.deleted_at.is_(None))
        .group_by(StockMovement.product_id)
        .subquery()
    )

    # Outerjoin pour inclure les produits SANS aucun mouvement (stock = 0)
    alerts = (
        db.query(
            Product.id.label("product_id"),
            Product.name.label("name"),
            Product.sku.label("sku"),
            Product.unit.label("unit"),
            Product.alert_threshold.label("alert_threshold"),
            func.coalesce(stock_subq.c.stock, 0).label("quantity"),
        )
        .outerjoin(stock_subq, stock_subq.c.product_id == Product.id)
        .filter(Product.entreprise_id == entreprise_id)
        .filter(Product.deleted_at.is_(None))
        .filter(Product.is_active.is_(True))
        .filter(func.coalesce(stock_subq.c.stock, 0) < Product.alert_threshold)
        .order_by(func.coalesce(stock_subq.c.stock, 0).asc())
        .all()
    )

    return [
        {
            "product_id": str(a.product_id),
            "name": a.name,
            "sku": a.sku,
            "unit": a.unit,
            "alert_threshold": float(a.alert_threshold),
            "quantity": float(a.quantity),
        }
        for a in alerts
    ]

@router.get("/export", response_class=PlainTextResponse)
def export_stock_csv(
    shop_id: UUID,
    entreprise_id: UUID = Depends(get_current_entreprise),
    db: Session = Depends(get_db),
):
    """Exporte le stock actuel au format CSV."""
    # On réutilise la méthode qu'on avait faite pour le dashboard
    stock_data = StockService(db).get_stock(shop_id, entreprise_id)
    
    output = io.StringIO()
    writer = csv.writer(output, delimiter=";") # Point-virgule pour Excel FR
    
    # En-têtes
    writer.writerow(["SKU", "Nom", "Quantité", "Unité", "Seuil d'alerte"])
    
    for item in stock_data:
        writer.writerow([
            item["sku"],
            item["product_name"],
            item["quantity"],
            item["unit"],
            item["alert_threshold"]
        ])
        
    return output.getvalue()