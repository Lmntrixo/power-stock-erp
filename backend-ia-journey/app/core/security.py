from pwdlib import PasswordHash
#import module for jwt
from datetime import datetime, timedelta,timezone
from uuid import UUID
import jwt
from fastapi import HTTPException,status
from app.core.database.connection import settings

def create_access_token(user_id:UUID,entreprise_id:UUID,role:str,expires_minutes:int|None=None):
    """cree un jwt signe contenant user_id,entreprise_id et role"""
    expire = datetime.now(timezone.utc) + timedelta(minutes=expires_minutes or settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    # Si role est un Enum (ex: RoleEnum.owner), on extrait sa valeur texte ("owner")
    role_value = role.value if hasattr(role, "value") else str(role)
    payload={
        "sub":str(user_id),
        "entreprise_id":str(entreprise_id),
        "role":role_value,
        "exp":expire,
        "iat":datetime.now(timezone.utc), #issued at
    }
    return jwt.encode(payload,settings.SECRET_KEY,algorithm=settings.ALGORITHM)

def decode_token(token:str):
    """decode un jwt et retourne son paylod, leve 401 si invalide ou expire"""
    try:
        return jwt.decode(token, settings.SECRET_KEY,algorithms=[settings.ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expire",
            headers={"WWW-Authenticate":"Bearer"})
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token invalide",
            headers={"WWW-Authenticate":"Bearer"}
        )

pwd_hash = PasswordHash.recommended()

def hash_password(plain_password: str)-> str:
    return pwd_hash.hash(plain_password)

def verify_password(plain_password:str, password_hashed:str)->bool:
    return pwd_hash.verify(plain_password,password_hashed)


