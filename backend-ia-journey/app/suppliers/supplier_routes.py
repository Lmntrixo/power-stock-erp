from uuid import UUID
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database.dependancies import get_db, get_current_entreprise, require_roles
from app.suppliers.suppliers_services import SupplierService
from app.suppliers.schema import SupplierCreate, SupplierUpdate, SupplierResponse
from app.users.model import APPUser
from app.users.schema import RoleEnum


router = APIRouter(prefix="/suppliers", tags=["suppliers"])


@router.post("", response_model=SupplierResponse, status_code=201)
def create_supplier(
    data: SupplierCreate,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    return SupplierService(db).create(data, entreprise_id)


@router.get("", response_model=list[SupplierResponse], status_code=200)
def list_suppliers(
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    return SupplierService(db).list_all(entreprise_id)


@router.get("/{supplier_id}", response_model=SupplierResponse, status_code=200)
def get_supplier(
    supplier_id: UUID,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    return SupplierService(db).get_by_id(supplier_id, entreprise_id)


@router.patch("/{supplier_id}", response_model=SupplierResponse, status_code=200)
def update_supplier(
    supplier_id: UUID,
    data: SupplierUpdate,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    return SupplierService(db).update(supplier_id, entreprise_id, data)


@router.delete("/{supplier_id}", status_code=204)
def delete_supplier(
    supplier_id: UUID,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner)),
    db: Session = Depends(get_db),
):
    SupplierService(db).delete(supplier_id, entreprise_id)
    return None