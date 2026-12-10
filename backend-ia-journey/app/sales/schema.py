from uuid import UUID
from decimal import Decimal
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict, field_validator


def _empty_to_none(v):
    if isinstance(v, str) and v.strip() == "":
        return None
    return v


class OrderItemCreate(BaseModel):
    """Une ligne de vente dans le body de creation.
    
    On ne recoit PAS unit_cost (copie par le serveur depuis product.purchase_price),
    on ne recoit PAS line_total (calcule).
    """
    product_id: UUID
    quantity: Decimal = Field(..., gt=0)                    # strictement positif
    unit_price: Decimal = Field(..., ge=0)                  # prix de vente negocie
    discount_amount: Decimal = Field(Decimal("0"), ge=0)    # remise sur la ligne


class SalesOrderCreate(BaseModel):
    """Body de POST /sales (creation d'un panier en draft)."""
    shop_id: UUID
    customer_id: Optional[UUID] = None
    items: list[OrderItemCreate] = Field(..., min_length=1)
    discount_amount: Decimal = Field(Decimal("0"), ge=0)    # remise globale
    tax_amount: Decimal = Field(Decimal("0"), ge=0)

    model_config = ConfigDict(extra="forbid")
    _v_cust = field_validator("customer_id", mode="before")(_empty_to_none)


class SalesOrderUpdate(BaseModel):
    """PATCH /sales/{id} - possible uniquement en draft."""
    customer_id: Optional[UUID] = None
    items: Optional[list[OrderItemCreate]] = None
    discount_amount: Optional[Decimal] = Field(None, ge=0)
    tax_amount: Optional[Decimal] = Field(None, ge=0)

    model_config = ConfigDict(extra="forbid")
    _v_cust = field_validator("customer_id", mode="before")(_empty_to_none)


class PaymentCreate(BaseModel):
    """Body de POST /sales/{id}/payments."""
    method: str = Field(..., max_length=50)                 # cash, mtn_momo, etc.
    amount: Decimal = Field(..., gt=0)                       # strictement positif
    provider_ref: Optional[str] = Field(None, max_length=100)


class OrderItemRead(BaseModel):
    id: UUID
    product_id: UUID
    product_name: str        # ← AJOUTER
    product_sku: str         # ← AJOUTER
    quantity: Decimal
    unit_price: Decimal
    unit_cost: Decimal
    discount_amount: Decimal
    line_total: Decimal
    returned_quantity: Decimal = Decimal("0") # <-- AJOUTER

    model_config = ConfigDict(from_attributes=True)


class PaymentRead(BaseModel):
    id: UUID
    method: str
    amount: Decimal
    provider_ref: Optional[str] = None
    status: str
    paid_at: Optional[datetime] = None
    received_by: Optional[UUID] = None

    model_config = ConfigDict(from_attributes=True)


class SalesOrderRead(BaseModel):
    id: UUID
    entreprise_id: UUID
    shop_id: UUID
    customer_id: Optional[UUID] = None
    order_number: str
    status: str
    subtotal: Decimal
    discount_amount: Decimal
    tax_amount: Decimal
    total_amount: Decimal
    amount_paid: Decimal
    sold_by: Optional[UUID] = None
    confirmed_at: Optional[datetime] = None
    items: list[OrderItemRead] = []
    payments: list[PaymentRead] = []

    model_config = ConfigDict(from_attributes=True)

class SaleProfitRead(BaseModel):
    """Calcul du benefice d'une vente (Sprint 7 bloc C).
    
    ANALOGIE : "combien j'ai gagne sur cette vente ?"
    
    Formule :
      revenue = subtotal - discount_global       (ce que le client paie pour la marchandise)
      cost    = SUM(unit_cost * quantity)         (ce que la marchandise m'a coute)
      profit  = revenue - cost
    
    La taxe n'entre pas dans le benefice (c'est de l'argent collecte
    pour l'Etat, pas pour le commercant).
    """
    order_id: UUID
    order_number: str
    revenue: Decimal        # subtotal - discount_amount
    cost: Decimal           # SUM(unit_cost * quantity)
    profit: Decimal         # revenue - cost
    margin_percent: Decimal # (profit / revenue) * 100, 0 si revenue=0


class PublicInvoiceRead(SalesOrderRead):
    # Informations entreprise
    enterprise_name: Optional[str] = None
    enterprise_address: Optional[str] = None
    enterprise_phone: Optional[str] = None
    enterprise_email: Optional[str] = None
    enterprise_niu: Optional[str] = None
    enterprise_logo_url: Optional[str] = None
    enterprise_legal_mention: Optional[str] = None
    
    # Informations boutique
    shop_name: Optional[str] = None
    shop_ville: Optional[str] = None
    
    # Informations client & vendeur
    customer_name: Optional[str] = None
    customer_niu: Optional[str] = None
    sold_by_name: Optional[str] = None

# --- SCHÉMAS POUR LES RETOURS ET ANNULATIONS ---
class SaleReturnItem(BaseModel):
    product_id: UUID
    quantity: Decimal = Field(..., gt=0)

class SaleReturnRequest(BaseModel):
    items: list[SaleReturnItem]
    reason: str

class SaleCancelRequest(BaseModel):
    reason: str = "Annulation manuelle"