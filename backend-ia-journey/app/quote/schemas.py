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

class QuoteRead(BaseModel):
    id: UUID
    quote_number: str
    status: str
    total_amount: Decimal
    valid_until: Optional[datetime] = None
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)