from app.users.model import APPUser
from sqlalchemy.orm import Session
from app.users.schema import UserCreate,UserUpdate
from uuid import UUID as uuid
from datetime import datetime, timezone

class AppUserRepository:
    def __init__(self,db:Session):
        self.db=db

    def get_by_id(self, user_id: uuid, entreprise_id: uuid):
        return (
            self.db.query(APPUser)
            .filter(APPUser.id == user_id)
            .filter(APPUser.entreprise_id == entreprise_id)
            .filter(APPUser.deleted_at.is_(None))
            .first()
        )
    def get_by_phone(self, phone: str, entreprise_id: uuid) -> APPUser | None:
        return (
            self.db.query(APPUser)
            .filter(APPUser.phone == phone)
            .filter(APPUser.entreprise_id == entreprise_id)
            .filter(APPUser.deleted_at.is_(None))
            .first()
        )

    def get_by_email(self,email:str,entreprise_id:uuid):
        return self.db.query(APPUser).filter(APPUser.email==email).filter(APPUser.entreprise_id==entreprise_id).filter( APPUser.deleted_at.is_(None)).first()

    def create_user(self, data: UserCreate, entreprise_id: uuid, password_hash: str) -> APPUser:
        new_user = APPUser(
            name = data.name,
            email = data.email,
            #password_hash = data.password_hash,
            phone = data.phone,
            role = data.role,
            is_active = data.is_active,
            entreprise_id = entreprise_id,
            password_hash=password_hash
        )
        self.db.add(new_user)
        self.db.commit()
        self.db.refresh(new_user)
        return new_user

    def get_all_user(self, entreprise_id: uuid) -> list[APPUser]:
        return (
            self.db.query(APPUser)
            .filter(APPUser.entreprise_id == entreprise_id, APPUser.deleted_at.is_(None))
            .all()
        )
    def delete_user(self,user_id:int,entreprise_id:uuid):
        user = self.db.query(APPUser).filter(APPUser.id==user_id, APPUser.entreprise_id==entreprise_id, APPUser.deleted_at.is_(None)).first()
        if not user:
            return None
        user.deleted_at = datetime.now(timezone.utc)
        self.db.commit()
        self.db.refresh(user)
        return user

    def update_user(self, data: UserUpdate, user_id: uuid, entreprise_id: uuid) -> APPUser | None:
        user = (
            self.db.query(APPUser)
            .filter(APPUser.id == user_id)
            .filter(APPUser.entreprise_id == entreprise_id)
            .filter(APPUser.deleted_at.is_(None))
            .first()
        )
        if not user:
            return None
        for key, value in data.model_dump(exclude_unset=True).items():
            setattr(user, key, value)
        self.db.commit()
        self.db.refresh(user)
        return user


    def get_by_identifier(self, identifier: str) -> APPUser | None:
        return (
            self.db.query(APPUser)
            .filter(
                (APPUser.email == identifier) | (APPUser.phone == identifier),
                APPUser.is_active.is_(True),
                APPUser.deleted_at.is_(None),
            )
            .first()
        )

    

    #
    def get_first_by_entreprise(self, entreprise_id: uuid)-> APPUser | None:
        #1. On part de la table AppUser
        return(
            self.db.query(APPUser)
            #2. Filtre multi-tenant: OBLIGATOIRE, sinon fuite cross-entreprise
            .filter(APPUser.entreprise_id == entreprise_id)
            #3. On ignore les soft-deleted (coherent avec deleted_at)
            .filter(APPUser.deleted_at.is_(None))
            #4.on ignore les desactives( sinon le stub pourait retourner un usractif)
            .filter(APPUser.is_active.is_(True))
            #5. Ordre deterministe : le plus ancien d'abord
            .order_by(APPUser.created_at.asc())
            #6. un seul resultat
            .first()
        )
    
#methode pour lelogin
    def get_active_by_phone(self,phone:str)->list[APPUser]:
        """retourne tous les users actifs avec ce phone, toutes entreprises confondues.
        utilise uniquement au login, seule exception a la regle filtrer par entreprise_id"""
        return(
            self.db.query(APPUser)
            .filter(APPUser.phone==phone)
            .filter(APPUser.deleted_at.is_(None))
            .filter(APPUser.is_active.is_(True))
            .all()
         )