from uuid import UUID as uuid
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.shop.models import Shop
from app.shop.shop_repository import ShopRepository
from app.users.model import APPUser, UserShop
from app.users.user_repository import AppUserRepository
from app.users.user_shop_repository import UserShopRepository


class UserShopService:
    """Service metier gerant l'assignation entre utilisateurs et boutiques."""

    def __init__(self, db: Session):
        self.db = db
        # Chaque repository reste responsable de ses propres requetes SQL
        self.user_shop_repo = UserShopRepository(db)
        self.user_repo = AppUserRepository(db)
        self.shop_repo = ShopRepository(db)

    def assign_user_to_shop(self, user_id: uuid, shop_id: uuid, entreprise_id: uuid) -> UserShop:
        """Assigne un utilisateur a une boutique appartenant a la meme entreprise."""
        # 1. Verifie que l'utilisateur existe bien dans cette entreprise (isolation multi-tenant)
        user = self.user_repo.get_by_id(user_id, entreprise_id)
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Utilisateur introuvable dans cette entreprise",
            )

        # 2. Verifie que la boutique existe bien dans cette entreprise (empeche le rattachement cross-tenant)
        shop = self.shop_repo.get_by_id(shop_id, entreprise_id)
        if shop is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Boutique introuvable dans cette entreprise",
            )

        # 3. Evite de creer deux fois la meme assignation dans user_shops
        existing = self.user_shop_repo.get_assignment(user_id, shop_id, entreprise_id)
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cet utilisateur est deja assigne a cette boutique",
            )

        # 4. Toutes les regles metier sont respectees : on cree l'assignation
        return self.user_shop_repo.assign(user_id, shop_id, entreprise_id)

    def unassign_user_from_shop(self, user_id: uuid, shop_id: uuid, entreprise_id: uuid) -> None:
        """Retire l'acces d'un utilisateur a une boutique."""
        # unassign() verifie deja l'entreprise_id et retourne False si le lien n'existe pas
        removed = self.user_shop_repo.unassign(user_id, shop_id, entreprise_id)
        if not removed:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Assignation introuvable",
            )

    def get_user_s_shops(self, user_id: uuid, entreprise_id: uuid) -> list[Shop]:
        """Retourne les boutiques auxquelles un utilisateur a acces."""
        # On valide d'abord l'existence du user pour distinguer 'user inconnu' (404) d'une liste vide ([])
        user = self.user_repo.get_by_id(user_id, entreprise_id)
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Utilisateur introuvable",
            )

        return self.user_shop_repo.list_shops_for_user(user_id, entreprise_id)

    def get_shop_s_users(self, shop_id: uuid, entreprise_id: uuid) -> list[APPUser]:
        """Retourne les utilisateurs assignes a une boutique."""
        # On valide d'abord l'existence de la boutique dans l'entreprise
        shop = self.shop_repo.get_by_id(shop_id, entreprise_id)
        if shop is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Boutique introuvable",
            )

        return self.user_shop_repo.list_users_for_shop(shop_id, entreprise_id)
