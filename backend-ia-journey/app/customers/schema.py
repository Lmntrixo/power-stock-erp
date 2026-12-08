from uuid import UUID
from decimal import Decimal
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict, EmailStr


class CustomerCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    phone: Optional[str] = Field(None, max_length=50)
    email: Optional[EmailStr] = None
    address: Optional[str] = Field(None, max_length=500)
    credit_limit: Optional[Decimal] = Field(None, ge=0)
    is_active: bool = True
    # ✅ AJOUTÉS
    niu: Optional[str] = Field(None, max_length=50)
    is_business: bool = False

    model_config = ConfigDict(extra="forbid")


class CustomerUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    phone: Optional[str] = Field(None, max_length=50)
    email: Optional[EmailStr] = None
    address: Optional[str] = Field(None, max_length=500)
    credit_limit: Optional[Decimal] = Field(None, ge=0)
    is_active: Optional[bool] = None
     # ✅ AJOUTÉS
    niu: Optional[str] = Field(None, max_length=50)
    is_business: Optional[bool] = False


    model_config = ConfigDict(extra="forbid")


class CustomerResponse(BaseModel):
    id: UUID
    entreprise_id: UUID
    name: str
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    credit_limit: Optional[Decimal] = None
    is_active: bool
    # ✅ AJOUTÉS
    niu: Optional[str] = None
    is_business: Optional[bool] = False

    model_config = ConfigDict(from_attributes=True)