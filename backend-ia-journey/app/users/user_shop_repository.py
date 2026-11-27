from uuid import UUID as uuid
from sqlalchemy.orm import Session
from app.users.model import UserShop, APPUser
from app.shop.models import Shop

class UserShopRepository:
    def __init__(self,db:Session):
        self.db = db

    def get_assignment(self, user_id:uuid, shop_id:uuid,entreprise_id:uuid)-> UserShop|None:
        return(
            self.db.query(UserShop)
            .filter(UserShop.user_id == user_id)
            .filter(UserShop.shop_id == shop_id)
            .filter(UserShop.entreprise_id == entreprise_id)
            .filter(UserShop.deleted_at.is_(None))
            .first()
        )
    def assign(self, user_id:uuid, shop_id:uuid, entreprise_id:uuid)->UserShop:
        assignment = UserShop(
            user_id = user_id,
            shop_id = shop_id,
            entreprise_id = entreprise_id,
        )
        self.db.add(assignment) 
        self.db.commit()
        self.db.refresh(assignment)
        return assignment

    def unassign(self, user_id:uuid, shop_id:uuid,entreprise_id:uuid)->bool:
        assignment = self.get_assignment(user_id,shop_id,entreprise_id)
        if assignment is None:
            return False
        self.db.delete(assignment) # hard delete: une assignation n'a pa d'historique utile
        self.db.commit()
        return True

    def list_shops_for_user(self, user_id:uuid, entreprise_id:uuid)->list[Shop]:
        return(
            self.db.query(Shop)
            .join(UserShop, UserShop.shop_id == Shop.id)
            .filter(UserShop.user_id == user_id)
            .filter (UserShop.entreprise_id == entreprise_id)
            .filter(UserShop.deleted_at.is_(None))
            .filter(Shop.deleted_at.is_(None))
            .all()
        )

    def list_users_for_shop(self, shop_id:uuid, entreprise_id:uuid)->list[APPUser]:
        return (
            self.db.query(APPUser)
            .join(UserShop, UserShop.user_id == APPUser.id)
            .filter(UserShop.shop_id == shop_id)
            .filter(UserShop.entreprise_id == entreprise_id)
            .filter(UserShop.deleted_at.is_(None))
            .filter(APPUser.deleted_at.is_(None))
            .all()
        )
    