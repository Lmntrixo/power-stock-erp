from pydantic import BaseModel, Field, ConfigDict, field_validator
from typing import Optional
from uuid import UUID as uuid
from app.entreprise.models import StatutEntreprise


class EntrepriseCreate(BaseModel):
    name: str = Field(..., max_length=100)
    address: str = Field(..., max_length=200)
    email: str = Field(..., max_length=100)
    phone_number: str = Field(..., max_length=20)
    business_type: str = Field(..., max_length=100)
    currency: str = Field(..., max_length=10)
    is_active: bool = Field(default=True)

    @field_validator("email", "phone_number", "niu", "legal_mention", "address", mode="before", check_fields=False)
    @classmethod
    def empty_str_to_none(cls, v):
        if isinstance(v, str) and not v.strip():
            return None
        return v

    model_config = ConfigDict(from_attributes=True)


class EntrepriseUpdate(BaseModel):
    name: Optional[str] = Field(None, max_length=100)
    address: Optional[str] = Field(None, max_length=200)
    email: Optional[str] = Field(None, max_length=100)
    phone_number: Optional[str] = Field(None, max_length=20)
    #business_type: Optional[str] = Field(None, max_length=100)
    currency: Optional[str] = Field(None, max_length=10)
    niu: Optional[str] = None
    legal_mention: Optional[str] = None
    logo_url: Optional[str] = None
    is_active: bool = Field(default=True)

    @field_validator("email", "phone_number", "niu", "legal_mention", "address", mode="before", check_fields=False)
    @classmethod
    def empty_str_to_none(cls, v):
        if isinstance(v, str) and not v.strip():
            return None
        return v


class EntrepriseResponse(BaseModel):
    id: uuid
    name: str
    address: Optional[str] = None
    email: Optional[str] = None
    phone_number: Optional[str] = None
    business_type: str
    currency: str
    is_active: bool
    # Statut exposé en lecture seule pour le frontend
    statut: StatutEntreprise
    niu: Optional[str] = None
    legal_mention: Optional[str] = None
    logo_url: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)