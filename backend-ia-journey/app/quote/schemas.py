from pydantic import BaseModel, Field, ConfigDict
from uuid import UUID
from decimal import Decimal
from datetime import datetime
from typing import Optional

class QuoteItemCreate(BaseModel):
    product_id: Optional[UUID] = None
    label: str
    quantity: Decimal = Field(..., gt=0)
    unit_price: Decimal = Field(..., ge=0)

class QuoteCreate(BaseModel):
    shop_id: UUID
    customer_id: Optional[UUID] = None
    customer_name: Optional[str] = None
    valid_until: Optional[datetime] = None
    items: list[QuoteItemCreate]

class QuoteItemRead(BaseModel):
    id: UUID
    product_id: Optional[UUID] = None
    label: str
    quantity: Decimal
    unit_price: Decimal
    line_total: Decimal
    model_config = ConfigDict(from_attributes=True)

# ✅ QuoteRead est défini APRÈS QuoteItemRead
class QuoteRead(BaseModel):
    id: UUID
    shop_id: UUID
    quote_number: str
    status: str
    total_amount: Decimal
    valid_until: Optional[datetime] = None
    created_at: datetime
    customer_id: Optional[UUID] = None
    customer_name: Optional[str] = None
    converted_order_id: Optional[UUID] = None
    items: list[QuoteItemRead] = []
    model_config = ConfigDict(from_attributes=True)

class QuoteStatusUpdate(BaseModel):
    status: str  # sent, accepted, expired, etc.