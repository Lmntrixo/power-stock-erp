from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from uuid import UUID
from datetime import datetime
from app.core.database.dependancies import get_db, get_current_entreprise, require_roles
from app.users.model import APPUser
from app.users.schema import RoleEnum
from app.expenses.models import Expense
from app.expenses.schemas import ExpenseCreate, ExpenseRead
# CORRIGE : import du modèle Shop pour vérifier l'isolation multi-tenant du shop_id
from app.shop.models import Shop

router = APIRouter(prefix="/expenses", tags=["expenses"])


@router.post("", response_model=ExpenseRead, status_code=201)
def create_expense(
    data: ExpenseCreate,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    # CORRIGE : vérifie que data.shop_id appartient bien à l'entreprise connectée
    shop = db.query(Shop).filter(Shop.id == data.shop_id, Shop.entreprise_id == entreprise_id).first()
    if not shop:
        raise HTTPException(404, "Boutique introuvable")

    expense = Expense(
        entreprise_id=entreprise_id,
        shop_id=data.shop_id,
        category=data.category,
        amount=data.amount,
        note=data.note,
        spent_at=data.spent_at or datetime.now(),
        created_by=current_user.id
    )
    db.add(expense)
    db.commit()
    db.refresh(expense)
    return expense


@router.get("", response_model=list[ExpenseRead])
def list_expenses(
    shop_id: UUID,
    # CORRIGE : ajout du filtre optionnel par catégorie
    category: str | None = Query(None),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    query = (
        db.query(Expense)
        .filter(Expense.entreprise_id == entreprise_id)
        .filter(Expense.shop_id == shop_id)
        .filter(Expense.deleted_at.is_(None))
    )
    if category:
        query = query.filter(Expense.category == category)
    return query.order_by(Expense.spent_at.desc()).all()


@router.delete("/{expense_id}", status_code=204)
def delete_expense(
    expense_id: UUID,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner)),
    db: Session = Depends(get_db),
):
    expense = db.query(Expense).filter(Expense.id == expense_id, Expense.entreprise_id == entreprise_id).first()
    if not expense:
        raise HTTPException(404, "Dépense introuvable")
    expense.deleted_at = datetime.now()
    db.commit()
    return None