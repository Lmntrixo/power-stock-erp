from sqlalchemy.orm import Session
from app.users.schema import UserCreate, UserUpdate
from app.users.user_repository import AppUserRepository
from app.shop.shop_repository import ShopRepository
from uuid import UUID as uuid
from fastapi import HTTPException, status


class APPUserService:
    def __init__(self, db: Session):
        self.db = db
        self.repository = AppUserRepository(db)
        self.shop_repo = ShopRepository(db)

    def Create_user(self, data: UserCreate, entreprise_id: uuid, password_hash: str):
        if data.email is not None:
            existing_email = self.repository.get_by_email(data.email, entreprise_id)
            if existing_email:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="utilisateur avec cet email existe deja",
                )

        if data.phone is not None:
            existing_phone = self.repository.get_by_phone(data.phone, entreprise_id)
            if existing_phone:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="utilisateur avec ce telephone existe deja",
                )

        return self.repository.create_user(data, entreprise_id, password_hash)


    def get_user_byid(self, user_id: uuid, entreprise_id: uuid):
        user = self.repository.get_by_id(user_id, entreprise_id)
        if user is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="aucun utilisateur")
        return user

    def get_allusers(self, entreprise_id: uuid):
        return self.repository.get_all_user(entreprise_id)

    def user_update(self, data: UserUpdate, user_id: uuid, entreprise_id: uuid):
        up_user = self.repository.update_user(data, user_id, entreprise_id)
        if up_user is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="utilisateur introuvable")
        return up_user

    def user_delete(self, user_id: uuid, entreprise_id: uuid):
        deleted = self.repository.delete_user(user_id, entreprise_id)
        if deleted is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="utilisateur introuvable")
        return deleted