from uuid import UUID
from decimal import Decimal
from datetime import datetime
from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict, field_validator


class MovementType(str, Enum):
    purchase_receipt = "purchase_receipt"
    sale = "sale"
    adjustment = "adjustment"
    loss = "loss"
    transfer_in = "transfer_in"
    transfer_out = "transfer_out"
    customer_return = "customer_return"
    supplier_return = "supplier_return"


MANUAL_TYPES = {
    MovementType.adjustment,
    MovementType.loss,
    MovementType.customer_return,
    MovementType.supplier_return,
}


def _empty_to_none(v):
    if isinstance(v, str) and v.strip() == "":
        return None
    return v


class StockMovementCreate(BaseModel):
    shop_id: UUID
    product_id: UUID
    movement_type: MovementType
    quantity: Decimal = Field(..., ne=0)
    unit_cost: Optional[Decimal] = Field(None, ge=0)
    reference_type: Optional[str] = Field(None, max_length=50)
    reference_id: Optional[UUID] = None
    reason: Optional[str] = Field(None, max_length=500)

    model_config = ConfigDict(extra="forbid")
    _v_ref = field_validator("reference_id", mode="before")(_empty_to_none)


class StockMovementResponse(BaseModel):
    id: UUID
    entreprise_id: UUID
    shop_id: UUID
    product_id: UUID
    movement_type: str
    quantity: Decimal
    unit_cost: Optional[Decimal] = None
    reference_type: Optional[str] = None
    reference_id: Optional[UUID] = None
    reference_number: Optional[str] = None   # ← AJOUTER
    reason: Optional[str] = None
    created_by: Optional[UUID] = None
    occurred_at: datetime

    model_config = ConfigDict(from_attributes=True)


class StockLine(BaseModel):
    product_id: UUID
    product_name: str
    sku: str
    unit: str
    quantity: Decimal
    alert_threshold: Decimal
    is_low_stock: bool