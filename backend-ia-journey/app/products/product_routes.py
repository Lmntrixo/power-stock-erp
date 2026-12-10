from uuid import UUID
from fastapi import APIRouter, Depends, Query,HTTPException
from sqlalchemy.orm import Session

from app.core.database.dependancies import get_db, get_current_entreprise, require_roles
from app.products.product_service import ProductService
from app.products.schema import ProductCreate, ProductUpdate, ProductResponse
from app.users.model import APPUser
from app.users.schema import RoleEnum

from fastapi import UploadFile, File
import csv
import io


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
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    """Importe des produits depuis un fichier CSV."""
    if not file.filename.endswith(".csv"):
        raise HTTPException(400, "Le fichier doit être au format CSV")
        
    content = await file.read()
    # On décode en utf-8-sig pour gérer les accents d'Excel
    csv_text = content.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(csv_text))
    
    created_count = 0
    service = ProductService(db)
    
    for row in reader:
        try:
            # On adapte les noms de colonnes du CSV à notre schéma
            data = ProductCreate(
                name=row["name"],
                sku=row["sku"],
                unit=row.get("unit", "pièce"),
                sale_price=float(row["sale_price"]),
                purchase_price=float(row.get("purchase_price", 0)),
                alert_threshold=float(row.get("alert_threshold", 0)),
                description=row.get("description"),
                is_active=True
            )
            service.create(data, entreprise_id)
            created_count += 1
        except Exception as e:
            # CORRIGE : rollback de la session pour éviter que les lignes suivantes échouent
            db.rollback()
            # On ignore les lignes en erreur (ex: SKU déjà existant)
            print(f"Erreur sur la ligne {row}: {e}")
            continue
            
    return {"message": f"{created_count} produits importés avec succès"}