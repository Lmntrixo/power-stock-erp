from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.auth.auth_service import AuthService
from app.auth.schema import LoginRequest, RegisterRequest, RegisterResponse, TokenResponse
from app.core.database.dependancies import get_db
#from app.auth.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse, status_code=200)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    token = AuthService(db).login(data.phone, data.password)
    return TokenResponse(access_token=token)


@router.post("/register", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED)
def register(data: RegisterRequest, db: Session = Depends(get_db)):
    """Route publique d'inscription : cree une entreprise + son owner et retourne un JWT."""
    owner, token = AuthService(db).register(data)
    return RegisterResponse(
        access_token=token,
        entreprise_id=owner.entreprise_id,
        user_id=owner.id,
    )