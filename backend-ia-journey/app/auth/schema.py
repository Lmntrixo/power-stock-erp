from typing import Optional
from uuid import UUID
from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    phone: str = Field(..., min_length=6)
    password: str = Field(..., min_length=3)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class RegisterRequest(BaseModel):
    """Schema d'inscription publique : cree une entreprise et son premier owner."""

    # --- Informations de l'entreprise (tenant) ---
    entreprise_name: str = Field(..., min_length=2, max_length=100)
    business_type: str = Field(..., max_length=100)
    address: Optional[str] = Field(None, max_length=200)
    entreprise_email: Optional[EmailStr] = None
    entreprise_phone: Optional[str] = Field(None, max_length=20)
    currency: str = Field(default="XAF", max_length=10)

    # --- Informations du proprietaire (pas de champ role : force cote serveur) ---
    owner_name: str = Field(..., min_length=2, max_length=150)
    owner_phone: str = Field(..., min_length=6)
    owner_email: Optional[EmailStr] = None
    password: str = Field(..., min_length=6)


class RegisterResponse(TokenResponse):
    """Reponse apres inscription : retourne le JWT + les IDs crees."""

    entreprise_id: UUID
    user_id: UUID