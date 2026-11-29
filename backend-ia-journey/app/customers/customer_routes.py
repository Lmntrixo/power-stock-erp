from uuid import UUID
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database.dependancies import get_db, get_current_entreprise, require_roles
from app.customers.customer_services import CustomerService
from app.customers.schema import CustomerCreate, CustomerUpdate, CustomerResponse
from app.users.model import APPUser
from app.users.schema import RoleEnum


router = APIRouter(prefix="/customers", tags=["customers"])


@router.post("", response_model=CustomerResponse, status_code=201)
def create_customer(
    data: CustomerCreate,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager, RoleEnum.cashier)),  # ← cashier OK
    db: Session = Depends(get_db),
):
    return CustomerService(db).create(data, entreprise_id)


@router.get("", response_model=list[CustomerResponse], status_code=200)
def list_customers(
    q: str | None = Query(None, description="Recherche sur name ou phone"),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager, RoleEnum.cashier)),  # ← cashier OK
    db: Session = Depends(get_db),
):
    return CustomerService(db).list_all(entreprise_id, q=q, skip=skip, limit=limit)


@router.get("/{customer_id}", response_model=CustomerResponse, status_code=200)
def get_customer(
    customer_id: UUID,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager, RoleEnum.cashier)),
    db: Session = Depends(get_db),
):
    return CustomerService(db).get_by_id(customer_id, entreprise_id)


@router.patch("/{customer_id}", response_model=CustomerResponse, status_code=200)
def update_customer(
    customer_id: UUID,
    data: CustomerUpdate,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),   # ← cashier exclu
    db: Session = Depends(get_db),
):
    return CustomerService(db).update(customer_id, entreprise_id, data)


@router.delete("/{customer_id}", status_code=204)
def delete_customer(
    customer_id: UUID,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner)),   # ← owner seul
    db: Session = Depends(get_db),
):
    CustomerService(db).delete(customer_id, entreprise_id)
    return None