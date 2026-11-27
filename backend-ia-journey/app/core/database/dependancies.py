from collections.abc import Generator
from sqlalchemy.orm import Session

from uuid import UUID
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from app.core.database.connection import SessionLocal
from app.core.security import decode_token
from app.users.model import APPUser
from app.users.schema import RoleEnum
from app.users.user_repository import AppUserRepository

bearer_scheme = HTTPBearer(auto_error=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _get_token_payload(credentials: HTTPAuthorizationCredentials | None) -> dict:
    """Valide la presence du header Bearer et decode le JWT."""
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token manquant, envoyez Authorization: Bearer <token>",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return decode_token(credentials.credentials)


def _parse_uuid_claim(payload: dict, claim: str) -> UUID:
    """Extrait et valide un claim UUID depuis le payload JWT."""
    raw_value = payload.get(claim)
    if raw_value is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Token invalide: {claim} manquant",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        return UUID(str(raw_value))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Token invalide: {claim} malforme",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def get_current_entreprise(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> UUID:
    """Lit l'entreprise_id depuis le JWT dans le header Authorization: Bearer <token>."""
    payload = _get_token_payload(credentials)
    return _parse_uuid_claim(payload, "entreprise_id")


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> APPUser:
    """Retourne l'utilisateur courant authentifie via le JWT (sub + entreprise_id)."""
    payload = _get_token_payload(credentials)
    user_id = _parse_uuid_claim(payload, "sub")
    entreprise_id = _parse_uuid_claim(payload, "entreprise_id")

    user = AppUserRepository(db).get_by_id(user_id=user_id, entreprise_id=entreprise_id)
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Utilisateur introuvable ou inactif",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def require_roles(*allowed_roles: RoleEnum):
    """Dependance de controle d'acces par role (RBAC)."""

    def role_checker(current_user: APPUser = Depends(get_current_user)) -> APPUser:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Permissions insuffisantes pour cette action",
            )
        return current_user

    return role_checker
