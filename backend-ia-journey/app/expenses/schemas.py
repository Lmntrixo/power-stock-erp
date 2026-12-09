from pydantic import BaseModel, Field, ConfigDict
from uuid import UUID
from decimal import Decimal
from datetime import datetime
from typing import Optional


class ExpenseCreate(BaseModel):
    shop_id: UUID
    category: str = Field(..., max_length=50)
    amount: Decimal = Field(..., gt=0)
    note: Optional[str] = Field(None, max_length=500)
    spent_at: Optional[datetime] = None


class ExpenseRead(BaseModel):
    id: UUID
    shop_id: UUID
    category: str
    amount: Decimal
    note: Optional[str]
    spent_at: datetime
    created_by: Optional[UUID]

    model_config = ConfigDict(from_attributes=True)