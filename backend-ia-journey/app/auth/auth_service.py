from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.schema import RegisterRequest
from app.core.security import create_access_token, hash_password, verify_password
from app.entreprise.entreprise_repository import EntrepriseRepository
from app.entreprise.models import Entreprise,StatutEntreprise
from app.users.model import APPUser
from app.users.schema import RoleEnum
from app.users.user_repository import AppUserRepository


class AuthService:
    def __init__(self, db: Session):
        self.db = db
        self.appuser_repo = AppUserRepository(db)
        self.entreprise_repo = EntrepriseRepository(db)

    def login(self, phone: str, password: str):
        users = self.appuser_repo.get_active_by_phone(phone)
        # 0 resultat : identifiants invalides, on ne revele pas si le numero existe
        if len(users) == 0:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Identifiants invalides",
            )
        # >1 resultat : ambiguite multi-tenant qu'on resoudra plus tard
        if len(users) > 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="plusieurs comptes avec ce numero,contacter votre administrateur",
            )

        user = users[0]

        # Verification du mot de passe
        if not verify_password(password, user.password_hash):
            # Meme message que 0 resultat pour empecher l'enumeration des utilisateurs
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Identifiants invalides",
            )

        # Generation du token avec les vraies donnees du user
        return create_access_token(
            user_id=user.id,
            entreprise_id=user.entreprise_id,
            role=user.role,
        )

    def register(self, data: RegisterRequest) -> tuple[APPUser, str]:
        """Cree atomiquement une entreprise et son premier utilisateur owner, puis genere un JWT."""

        # 1. Verifications d'unicite AVANT toute ecriture en base
        #    - Le nom et l'email d'une entreprise doivent etre uniques
        if self.entreprise_repo.get_by_name(data.entreprise_name):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Une entreprise avec ce nom existe deja",
            )

        if data.entreprise_email and self.entreprise_repo.get_by_email(data.entreprise_email):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Une entreprise avec cet email existe deja",
            )

        #    - Le telephone sert d'identifiant au login : on refuse un numero deja actif
        if self.appuser_repo.get_active_by_phone(data.owner_phone):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Un compte actif existe deja avec ce numero de telephone",
            )

        #    - L'email utilisateur a une contrainte UNIQUE globale en base
        if data.owner_email and self.db.query(APPUser).filter(APPUser.email == data.owner_email).first():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Un utilisateur avec cet email existe deja",
            )

        # 2. Transaction atomique : soit l'entreprise ET l'owner sont crees, soit rien du tout
        try:
            # 2a. Creation de l'entreprise en memoire de session
            entreprise = Entreprise(
                name=data.entreprise_name,
                business_type=data.business_type,
                address=data.address,
                phone_number=data.entreprise_phone,
                email=data.entreprise_email,
                currency=data.currency,
                is_active=True,
                statut=StatutEntreprise.en_attente,  # Bloque l'accès tant que non validée
            )
            self.db.add(entreprise)
            # flush() envoie l'INSERT a PostgreSQL sans valider la transaction :
            # cela permet de recuperer entreprise.id (UUID) pour lier le user juste apres.
            self.db.flush()

            # 2b. Hashage du mot de passe (on ne stocke jamais le mot de passe en clair)
            password_hash = hash_password(data.password)

            # 2c. Creation du premier utilisateur avec le role force a owner cote serveur
            owner = APPUser(
                name=data.owner_name,
                email=data.owner_email,
                phone=data.owner_phone,
                password_hash=password_hash,
                role=RoleEnum.owner,
                is_active=True,
                entreprise_id=entreprise.id,
            )
            self.db.add(owner)

            # 2d. Un seul commit() valide les deux insertions ensemble
            self.db.commit()
            self.db.refresh(owner)

        except IntegrityError as exc:
            # En cas de collision concurrente (contrainte UNIQUE), on annule tout
            self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Conflit lors de l'inscription (donnee deja utilisee)",
            ) from exc
        except Exception:
            # Toute autre erreur annule la transaction pour eviter une entreprise orpheline
            self.db.rollback()
            raise

        # 3. Generation du JWT pour connecter immediatement le nouvel utilisateur
        token = create_access_token(
            user_id=owner.id,
            entreprise_id=owner.entreprise_id,
            role=owner.role,
        )
        return owner, token
