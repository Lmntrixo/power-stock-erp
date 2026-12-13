from uuid import UUID
from decimal import Decimal
from typing import Optional, Any
from pydantic import BaseModel, Field, ConfigDict, field_validator


def _empty_to_none(v):
    if isinstance(v, str) and v.strip() == "":
        return None
    return v


class ProductCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    sku: str = Field(..., min_length=1, max_length=100)
    unit: str = Field(..., min_length=1, max_length=50)
    sale_price: Decimal = Field(..., ge=0)
    purchase_price: Decimal = Field(0, ge=0)
    alert_threshold: Decimal = Field(0, ge=0)
    category_id: Optional[UUID] = None
    barcode: Optional[str] = Field(None, max_length=100)
    description: Optional[str] = None
    image_url: Optional[str] = Field(None, max_length=500)
    is_active: bool = True
    # Dictionnaire libre pour les champs spécifiques au métier
    attributes: dict[str, Any] = Field(default_factory=dict)

    model_config = ConfigDict(extra="forbid")
    _v_cat = field_validator("category_id", mode="before")(_empty_to_none)


class ProductUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    sku: Optional[str] = Field(None, min_length=1, max_length=100)
    unit: Optional[str] = Field(None, min_length=1, max_length=50)
    sale_price: Optional[Decimal] = Field(None, ge=0)
    purchase_price: Optional[Decimal] = Field(None, ge=0)
    alert_threshold: Optional[Decimal] = Field(None, ge=0)
    category_id: Optional[UUID] = None
    barcode: Optional[str] = Field(None, max_length=100)
    description: Optional[str] = None
    image_url: Optional[str] = Field(None, max_length=500)
    is_active: Optional[bool] = None
    attributes: Optional[dict[str, Any]] = None

    model_config = ConfigDict(extra="forbid")
    _v_cat = field_validator("category_id", mode="before")(_empty_to_none)


class ProductResponse(BaseModel):
    id: UUID
    entreprise_id: UUID
    category_id: Optional[UUID] = None
    name: str
    sku: str
    barcode: Optional[str] = None
    unit: str
    sale_price: Decimal
    purchase_price: Decimal
    alert_threshold: Decimal
    description: Optional[str] = None
    image_url: Optional[str] = None
    is_active: bool
    attributes: dict[str, Any] = Field(default_factory=dict)

    model_config = ConfigDict(from_attributes=True)