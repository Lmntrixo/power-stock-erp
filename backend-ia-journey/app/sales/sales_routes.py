from datetime import datetime
from uuid import UUID
from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session
from app.sync.idempotency import execute_idempotent

from app.core.database.dependancies import get_db, get_current_entreprise, require_roles
from app.sales.sales_services import SalesService
from app.sales.schema import (
    SalesOrderCreate,
    SalesOrderUpdate,
    SalesOrderRead,
    PaymentCreate,
    PaymentRead,
    SaleProfitRead,
    SaleCancelRequest,
    SaleReturnRequest
)
from app.users.model import APPUser
from app.users.schema import RoleEnum


router = APIRouter(prefix="/sales", tags=["sales"])

# Tous les roles peuvent gerer les ventes (le cashier est a la caisse).
_ALL_SELLERS = (RoleEnum.owner, RoleEnum.manager, RoleEnum.cashier)


# =========================================================================
# CREATE - Ouvrir un panier (statut draft, pas de stock modifie)
# =========================================================================
@router.post("", response_model=SalesOrderRead, status_code=201)
def create_sale(
    data: SalesOrderCreate,
    request: Request,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(*_ALL_SELLERS)),
    db: Session = Depends(get_db),
):
    return execute_idempotent(
        db=db,
        entreprise_id=entreprise_id,
        request=request,
        endpoint="POST /sales",
        fn=lambda: SalesService(db).create(data, entreprise_id, current_user.id),
        response_model=SalesOrderRead,
    )


# =========================================================================
# LIST - Toutes les ventes (avec filtres)
# =========================================================================
@router.get("", response_model=list[SalesOrderRead], status_code=200)
def list_sales(
    shop_id: UUID | None = Query(None, description="Filtre par boutique"),
    customer_id: UUID | None = Query(None, description="Filtre par client"),
    status: str | None = Query(None, description="Filtre par statut"),
    # CORRIGE : ajout des filtres from_date et to_date utilisés par Sales.jsx
    from_date: datetime | None = Query(None, description="Date de début"),
    to_date: datetime | None = Query(None, description="Date de fin"),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(*_ALL_SELLERS)),
    db: Session = Depends(get_db),
):
    """Liste les ventes, triees par date de creation decroissante."""
    items = SalesService(db).list_all(
        entreprise_id,
        shop_id=shop_id,
        customer_id=customer_id,
        status=status,
        skip=skip,
        limit=limit,
    )
    # CORRIGE : filtrage par date (from_date / to_date) sans modifier SalesService.list_all
    if from_date:
        from_naive = from_date.replace(tzinfo=None)
        items = [s for s in items if s.created_at and s.created_at.replace(tzinfo=None) >= from_naive]
    if to_date:
        to_naive = to_date.replace(tzinfo=None)
        items = [s for s in items if s.created_at and s.created_at.replace(tzinfo=None) <= to_naive]
    return items


# =========================================================================
# GET - Detail d'une vente (avec items et payments)
# =========================================================================
@router.get("/{order_id}", response_model=SalesOrderRead, status_code=200)
def get_sale(
    order_id: UUID,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(*_ALL_SELLERS)),
    db: Session = Depends(get_db),
):
    """Retourne une vente avec ses lignes et ses paiements."""
    return SalesService(db).get_by_id(order_id, entreprise_id)


# =========================================================================
# UPDATE - Modifier un panier (uniquement en draft)
# =========================================================================
@router.patch("/{order_id}", response_model=SalesOrderRead, status_code=200)
def update_sale(
    order_id: UUID,
    data: SalesOrderUpdate,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(*_ALL_SELLERS)),
    db: Session = Depends(get_db),
):
    """Modifie une vente en brouillon. Refuse si statut != draft.
    ANALOGIE : le caissier retire un article du panier avant validation.
    """
    return SalesService(db).update(order_id, entreprise_id, data)


# =========================================================================
# CONFIRM - Valider la vente -> LE STOCK SORT
# =========================================================================
@router.post("/{order_id}/confirm", response_model=SalesOrderRead, status_code=200)
def confirm_sale(
    order_id: UUID,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(*_ALL_SELLERS)),
    db: Session = Depends(get_db),
):
    """Valide la vente. CREE UN MOUVEMENT DE STOCK PAR LIGNE.
    
    TRANSACTION ATOMIQUE :
      1. Verifie que tous les produits ont assez de stock (avant tout mouvement)
      2. Cree les mouvements 'sale' (negatifs) sans commit
      3. Commit unique a la fin
    
    ANALOGIE : le caissier appuie sur "valider". C'est a ce moment
    que la marchandise est consideree comme sortie du stock.
    """
    return SalesService(db).confirm(order_id, entreprise_id, current_user.id)


##gerer les payemet des ventes

# =========================================================================
# PAYMENT - Ajouter un paiement
# =========================================================================
@router.post("/{order_id}/payments", response_model=PaymentRead, status_code=201)
def add_payment(
    order_id: UUID,
    data: PaymentCreate,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(*_ALL_SELLERS)),
    db: Session = Depends(get_db),
):
    """Ajoute un paiement et met a jour le statut de la vente.
    
    - 'confirmed' + paiement total -> 'paid'
    - 'confirmed' + paiement partiel -> 'partially_paid'
    - 'partially_paid' + paiement complementaire -> 'paid' si total atteint
    
    Le cashier peut encaisser (c'est son travail).
    """
    return SalesService(db).add_payment(
        order_id, entreprise_id, data, current_user.id
    )


# =========================================================================
# RETURN - Retour partiel de marchandise
# =========================================================================
@router.post("/{order_id}/return", response_model=SalesOrderRead, status_code=200)
def return_sale_items(
    order_id: UUID,
    data: SaleReturnRequest,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    """Enregistre un retour partiel d'articles et met à jour le stock et les finances."""
    return SalesService(db).return_items(order_id, entreprise_id, data, current_user.id)

# =========================================================================
# CANCEL - Annuler une vente
# =========================================================================
@router.post("/{order_id}/cancel", response_model=SalesOrderRead, status_code=200)
def cancel_sale(
    order_id: UUID,
    data:SaleCancelRequest = None, #Ajout pour recuperer le motif
    entreprise_id: UUID = Depends(get_current_entreprise),
    # Annulation : owner + manager seulement. Le cashier ne peut PAS annuler
    # (il doit appeler son responsable pour une annulation).
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager,RoleEnum.cashier)),
    db: Session = Depends(get_db),
):
    """Annule une vente.
    
    - draft -> cancelled (simple)
    - confirmed avec amount_paid=0 -> cancelled + mouvements 'customer_return'
    - paid OU amount_paid>0 -> 400 (remboursement manuel)
    
    ANALOGIE : un responsable valide l'annulation. Le cashier seul ne peut pas.
    """
    reason = data.reason if data else "Annulation manuelle"
    return SalesService(db).cancel(order_id, entreprise_id, current_user.id,reason,user_role=current_user.role)


# =========================================================================
# PROFIT - Calcul du benefice d'une vente
# =========================================================================
@router.get("/{order_id}/profit", response_model=SaleProfitRead, status_code=200)
def get_sale_profit(
    order_id: UUID,
    entreprise_id: UUID = Depends(get_current_entreprise),
    # Benefice : owner + manager uniquement (le cashier n'a pas a voir les marges)
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    """Calcule le benefice d'une vente confirmee ou payee.
    
    profit = (subtotal - discount_global) - SUM(unit_cost * quantity)
    """
    return SalesService(db).get_profit(order_id, entreprise_id)