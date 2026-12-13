from datetime import datetime
from decimal import Decimal
from typing import Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field
from app.cash.models import CashSessionStatus


class CashSessionOpen(BaseModel):
    shop_id: UUID
    initial_amount: Decimal = Field(..., ge=0)
    notes: Optional[str] = None


class CashSessionClose(BaseModel):
    counted_amount: Decimal = Field(..., ge=0)
    notes: Optional[str] = None


class CashSessionRead(BaseModel):
    id: UUID
    shop_id: UUID
    user_id: Optional[UUID]
    status: CashSessionStatus
    opened_at: datetime
    closed_at: Optional[datetime]
    initial_amount: Decimal
    expected_amount: Decimal
    counted_amount: Optional[Decimal]
    variance: Optional[Decimal]
    notes: Optional[str]
    model_config = ConfigDict(from_attributes=True)


class CashSessionStats(BaseModel):
    session: CashSessionRead
    cash_sales: Decimal
    cash_expenses: Decimal
    expected_in_drawer: Decimal
    # Indispensable pour que FastAPI renvoie les encaissements hors tiroir au frontend
    mtn_momo_sales: Decimal = Decimal("0")
    orange_money_sales: Decimal = Decimal("0")
    bank_sales: Decimal = Decimal("0")
    other_sales: Decimal = Decimal("0")