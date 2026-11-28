from uuid import UUID
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database.dependancies import get_db, get_current_entreprise, require_roles
from app.products.product_service import ProductService
from app.products.schema import ProductCreate, ProductUpdate, ProductResponse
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