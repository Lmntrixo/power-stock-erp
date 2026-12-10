from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID, uuid4
from fastapi import APIRouter, Depends, Query, HTTPException, UploadFile, File
from sqlalchemy import func
from sqlalchemy.orm import Session
import csv
import io

from app.core.database.dependancies import get_db, get_current_entreprise, require_roles
from app.products.product_service import ProductService
from app.products.schema import ProductCreate, ProductUpdate, ProductResponse
from app.categories.models import Category
from app.stock_movements.models import StockMovement
from app.shop.models import Shop
from app.users.model import APPUser
from app.users.schema import RoleEnum


router = APIRouter(prefix="/products", tags=["products"])


@router.post("", response_model=ProductResponse, status_code=201)
def create_product(
    data: ProductCreate,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    return ProductService(db).create(data, entreprise_id)


@router.get("", response_model=list[ProductResponse], status_code=200)
def list_products(
    q: str | None = Query(None, description="Recherche sur name ou sku"),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    entreprise_id: UUID = Depends(get_current_entreprise),
    db: Session = Depends(get_db),
):
    items, _ = ProductService(db).list_all(entreprise_id, q=q, skip=skip, limit=limit)
    return items


@router.get("/{product_id}", response_model=ProductResponse, status_code=200)
def get_product(
    product_id: UUID,
    entreprise_id: UUID = Depends(get_current_entreprise),
    db: Session = Depends(get_db),
):
    return ProductService(db).get_by_id(product_id, entreprise_id)


@router.patch("/{product_id}", response_model=ProductResponse, status_code=200)
def update_product(
    product_id: UUID,
    data: ProductUpdate,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    return ProductService(db).update(product_id, entreprise_id, data)


@router.delete("/{product_id}", status_code=204)
def delete_product(
    product_id: UUID,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner)),
    db: Session = Depends(get_db),
):
    ProductService(db).delete(product_id, entreprise_id)
    return None


@router.post("/import/csv", status_code=201)
async def import_products_csv(
    file: UploadFile = File(...),
    shop_id: UUID | None = Query(None, description="Boutique pour initialiser le stock de départ"),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    """Importe des produits depuis un fichier CSV (avec catégorie et stock initial optionnels)."""
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(400, "Le fichier doit être au format CSV")

    if shop_id:
        shop = db.query(Shop).filter(Shop.id == shop_id, Shop.entreprise_id == entreprise_id).first()
        if not shop:
            raise HTTPException(404, "Boutique introuvable")

    content = await file.read()
    csv_text = content.decode("utf-8-sig")

    # Détecte ',' ou ';' (fréquent sur Excel en français)
    try:
        dialect = csv.Sniffer().sniff(csv_text[:2048], delimiters=",;")
    except csv.Error:
        dialect = csv.excel

    reader = csv.DictReader(io.StringIO(csv_text), dialect=dialect)

    created_count = 0
    errors = []
    service = ProductService(db)

    for line_num, raw_row in enumerate(reader, start=2):
        row = {k.strip(): (v.strip() if isinstance(v, str) else v) for k, v in raw_row.items() if k}
        if not row.get("name"):
            continue

        try:
            # 1. Catégorie (get-or-create)
            category_id = None
            cat_name = row.get("category")
            if cat_name:
                category = (
                    db.query(Category)
                    .filter(Category.entreprise_id == entreprise_id, func.lower(Category.name) == cat_name.lower())
                    .first()
                )
                if not category:
                    category = Category(entreprise_id=entreprise_id, name=cat_name)
                    db.add(category)
                    db.flush()
                category_id = category.id

            # 2. Création du produit (SKU auto-généré si absent)
            sku = row.get("sku") or f"PRD-{uuid4().hex[:8].upper()}"
            data = ProductCreate(
                name=row["name"],
                sku=sku,
                unit=row.get("unit") or "pièce",
                sale_price=float(row["sale_price"]),
                purchase_price=float(row.get("purchase_price") or 0),
                alert_threshold=float(row.get("alert_threshold") or 0),
                description=row.get("description") or None,
                category_id=category_id,
                is_active=True,
            )
            product = service.create(data, entreprise_id)

            # 3. Stock initial de la boutique si shop_id + initial_stock > 0
            initial_stock_val = float(row.get("initial_stock") or 0)
            if shop_id and initial_stock_val > 0:
                db.add(
                    StockMovement(
                        entreprise_id=entreprise_id,
                        shop_id=shop_id,
                        product_id=product.id,
                        movement_type="adjustment",
                        quantity=Decimal(str(initial_stock_val)),
                        reason="Stock initial onboarding",
                        occurred_at=datetime.now(timezone.utc),
                        created_by=current_user.id,
                    )
                )
                db.commit()

            created_count += 1
        except Exception as e:
            db.rollback()
            if len(errors) < 10:
                errors.append(f"Ligne {line_num} ({row.get('name', '?')}): {e}")
            continue

    return {
        "message": f"{created_count} produits importés avec succès",
        "created_count": created_count,
        "errors": errors,
    }