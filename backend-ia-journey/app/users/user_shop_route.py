"""
Route : User-Shop Assignment
=============================
Ce fichier définit les 4 routes REST pour gérer l'affectation
des utilisateurs aux boutiques (shop) de l'entreprise.

Toutes les routes sont protégées par JWT (get_current_entreprise)
et par RBAC (require_roles) selon les droits nécessaires.

Multi-tenant : chaque action est cloisonnée par l'entreprise_id
extrait du token JWT — un utilisateur ne peut pas voir/modifier
les données d'une autre entreprise.
"""

from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

#from app.core.database.connection import get_db
from app.core.database.dependancies import get_db, get_current_entreprise, require_roles
from app.users.schema import RoleEnum
from app.users.user_shop_service import UserShopService
from app.users.schema import UserShopResponse, ShopSimple, UserResponse
from app.users.model import APPUser

# -----------------------------------------------------------------
# Création du router FastAPI
# Les routes seront préfixées dans main.py (ex: /api/v1)
# Le tag "user-shops" les regroupe dans la doc Swagger
# -----------------------------------------------------------------
router = APIRouter( tags=["user-shops"])


# -----------------------------------------------------------------
# POST /users/{user_id}/shops/{shop_id}
# Affecter un utilisateur à une boutique
#
# Droits : owner, (seul lui peut affecter des agents)
# Réponse : 201 Created + message de confirmation
# -----------------------------------------------------------------
@router.post(
    "/users/{user_id}/shops/{shop_id}",
    response_model=UserShopResponse,
    status_code=201,
)
def assign_user_to_shop(
    user_id: UUID,
    shop_id: UUID,
    db: Session = Depends(get_db),
    entreprise_id: UUID = Depends(get_current_entreprise),   # Extrait du JWT
    current_user: APPUser= Depends(require_roles(RoleEnum.owner)),  # RBAC
):
    
    service = UserShopService(db).assign_user_to_shop(user_id,shop_id, entreprise_id)
    return service
    


# -----------------------------------------------------------------
# DELETE /users/{user_id}/shops/{shop_id}
# Retirer un utilisateur d'une boutique
#
# Droits : owner
# Réponse : 200 OK + message de confirmation (ou 404 si lien inexistant)
# -----------------------------------------------------------------
@router.delete(
    "/users/{user_id}/shops/{shop_id}",
    status_code=204,
)
def unassign_user_from_shop(
    user_id: UUID,
    shop_id: UUID,
    db: Session = Depends(get_db),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user:APPUser = Depends(require_roles(RoleEnum.owner)),
):
    """
    Retire le lien entre l'utilisateur `user_id` et la boutique `shop_id`.
    - Lève 404 si le lien n'existe pas
    """
    UserShopService(db).unassign_user_from_shop(user_id, shop_id,entreprise_id)
    return None 


# -----------------------------------------------------------------
# GET /users/{user_id}/shops
# Lister toutes les boutiques d'un utilisateur
#
# Droits : owner, manager,
#   → le cashier peut consulter ses propres boutiques
# Réponse : liste de boutiques (Shop)
# -----------------------------------------------------------------
@router.get(
    "/users/{user_id}/shops",
    response_model=list[ShopSimple],
    status_code=200,
)
def get_shops_from_user(
    user_id: UUID,
    db: Session = Depends(get_db),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser= Depends(require_roles(RoleEnum.owner, RoleEnum.manager, RoleEnum.cashier)),
):
    """
    Retourne la liste des boutiques d'un utilisateur.
    - Vérifie que l'utilisateur appartient bien à l'entreprise (multi-tenant)
    """
    return UserShopService(db).get_user_s_shops(user_id, entreprise_id)
    


# -----------------------------------------------------------------
# GET /shops/{shop_id}/users
# Lister tous les utilisateurs d'une boutique
#
# Droits : owner, manager (consultation de l'équipe d'une boutique)
# Réponse : liste d'utilisateurs (APPUser)
# -----------------------------------------------------------------
@router.get(
    "/shops/{shop_id}/users",
    response_model=list[UserResponse],
    status_code=200,
)
def get_users_from_shop(
    shop_id: UUID,
    db: Session = Depends(get_db),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user:APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
):
    """
    Retourne la liste des utilisateurs affectés à une boutique.
    - Vérifie que la boutique appartient bien à l'entreprise (multi-tenant)
    """
    return UserShopService(db).get_shop_s_users(shop_id, entreprise_id)
    
