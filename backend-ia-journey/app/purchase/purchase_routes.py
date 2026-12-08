from uuid import UUID
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database.dependancies import get_db, get_current_entreprise, require_roles
from app.purchase.purchase_service import PurchaseService
from app.purchase.schema import PurchaseCreate, PurchaseUpdate, PurchaseRead, PurchaseReceiveRequest
from app.users.model import APPUser
from app.users.schema import RoleEnum


router = APIRouter(prefix="/purchases", tags=["purchases"])


# =========================================================================
# CREATE - Nouveau bon de commande (statut draft, aucun stock modifie)
# =========================================================================
@router.post("", response_model=PurchaseRead, status_code=201)
def create_purchase(
    data: PurchaseCreate,
    entreprise_id: UUID = Depends(get_current_entreprise),
    # Owner + Manager : decisions d'achat, pas le cashier
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    """Cree un achat en brouillon. Le stock n'est PAS touche.
    ANALOGIE : on remplit le bon de commande papier, mais on ne l'envoie pas encore."""
    return PurchaseService(db).create(data, entreprise_id, current_user.id)


# =========================================================================
# LIST - Tous les achats de l'entreprise (avec filtres optionnels)
# =========================================================================
@router.get("", response_model=list[PurchaseRead], status_code=200)
def list_purchases(
    shop_id: UUID | None = Query(None, description="Filtre par boutique"),
    supplier_id: UUID | None = Query(None, description="Filtre par fournisseur"),
    status: str | None = Query(None, description="Filtre par statut (draft/ordered/received/cancelled)"),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    """Liste les achats, tries par date de creation decroissante.
    ANALOGIE : le registre des bons de commande de la boutique."""
    return PurchaseService(db).list_all(
        entreprise_id,
        shop_id=shop_id,
        supplier_id=supplier_id,
        status=status,
        skip=skip,
        limit=limit,
    )


# =========================================================================
# GET - Detail d'un achat (avec ses lignes)
# =========================================================================
@router.get("/{purchase_id}", response_model=PurchaseRead, status_code=200)
def get_purchase(
    purchase_id: UUID,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    """Retourne un achat avec toutes ses lignes (items charges via lazy=selectin)."""
    return PurchaseService(db).get_by_id(purchase_id, entreprise_id)


# =========================================================================
# UPDATE - Modifier un achat (UNIQUEMENT en statut draft)
# =========================================================================
@router.patch("/{purchase_id}", response_model=PurchaseRead, status_code=200)
def update_purchase(
    purchase_id: UUID,
    data: PurchaseUpdate,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    """Modifie un achat en brouillon. Tente un 400 si statut != draft.
    ANALOGIE : on rature le bon de commande avant de l'envoyer."""
    return PurchaseService(db).update(purchase_id, entreprise_id, data)


# =========================================================================
# ORDER - Transition draft -> ordered
# =========================================================================
@router.post("/{purchase_id}/order", response_model=PurchaseRead, status_code=200)
def order_purchase(
    purchase_id: UUID,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    """Marque le bon comme envoye au fournisseur. AUCUN mouvement de stock.
    ANALOGIE : on a faxe le bon au fournisseur, on attend le camion."""
    return PurchaseService(db).order(purchase_id, entreprise_id)


# =========================================================================
# RECEIVE - Transition draft/ordered -> received (LE STOCK ENTRE ICI)
# =========================================================================
@router.post("/{purchase_id}/receive", response_model=PurchaseRead, status_code=200)
def receive_purchase(
    purchase_id: UUID,
    data: PurchaseReceiveRequest, #body avec quantite
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    """Recoit la marchandise. CREE UN MOUVEMENT DE STOCK PAR LIGNE.
    
    TRANSACTION ATOMIQUE : si une seule ligne echoue, AUCUN mouvement
    n'est cree (rollback complet). Pas de reception partielle possible.
    
    ANALOGIE : le virement bancaire. Si le credit echoue, le debit est annule.
    """
    return PurchaseService(db).receive(purchase_id, entreprise_id,data, current_user.id)


# =========================================================================
# CANCEL - Transition draft/ordered -> cancelled
# =========================================================================
@router.post("/{purchase_id}/cancel", response_model=PurchaseRead, status_code=200)
def cancel_purchase(
    purchase_id: UUID,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    """Annule un achat AVANT reception.
    
    Un achat 'received' ne peut pas etre annule : il faut faire un
    retour fournisseur (mouvement supplier_return) pour compenser.
    ANALOGIE : on ne peut pas annuler un colis deja livre, on le renvoie.
    """
    return PurchaseService(db).cancel(purchase_id, entreprise_id)