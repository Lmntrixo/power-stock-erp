from uuid import UUID
from decimal import Decimal
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict, field_validator


def _empty_to_none(v):
    if isinstance(v, str) and v.strip() == "":
        return None
    return v


class PurchaseItemCreate(BaseModel):
    """
    Une ligne dans le body de creation d'un achat.
    
    ANALOGIE : le gerant ecrit "10 sacs de riz a 5000 XAF".
    Le serveur calcule line_total (= 10 * 5000 = 50 000).
    
    On ne recoit PAS line_total du client (securite : il pourrait mentir).
    """
    product_id: UUID
    quantity: Decimal = Field(..., gt=0)         # strictement positif
    unit_cost: Decimal = Field(..., ge=0)        # positif ou nul (produit gratuit ?)


class PurchaseCreate(BaseModel):
    """
    Body de POST /purchases.
    
    - shop_id : ou on recoit la marchandise
    - supplier_id : a qui on commande
    - reference : numero de facture fournisseur (optionnel)
    - items : liste des lignes
    """
    shop_id: UUID
    supplier_id: UUID
    reference: Optional[str] = Field(None, max_length=100)
    notes: Optional[str] = Field(None, max_length=500)
    items: list[PurchaseItemCreate] = Field(..., min_length=1)  # au moins 1 ligne


class PurchaseItemUpdate(BaseModel):
    """Pour PATCH /purchases/{id} : remplacer toutes les lignes d'un coup.
    On utilise une liste complete plutot qu'un patch ligne par ligne
    (plus simple : "voici les nouvelles lignes, remplace tout")."""
    product_id: UUID
    quantity: Decimal = Field(..., gt=0)
    unit_cost: Decimal = Field(..., ge=0)


class PurchaseUpdate(BaseModel):
    """PATCH /purchases/{id} : modifie reference, notes ou items.
    Possible SEULEMENT en statut draft (le service le verifie)."""
    reference: Optional[str] = Field(None, max_length=100)
    notes: Optional[str] = Field(None, max_length=500)
    items: Optional[list[PurchaseItemUpdate]] = None


class PurchaseItemRead(BaseModel):
    """Sortie : une ligne complete (avec line_total calcule)."""
    id: UUID
    product_id: UUID
    quantity: Decimal
    unit_cost: Decimal
    line_total: Decimal
    received_quantity: Decimal = Decimal("0")  # NOUVEAU
    model_config = ConfigDict(from_attributes=True)


class PurchaseRead(BaseModel):
    """Sortie : un achat complet avec ses lignes."""
    id: UUID
    entreprise_id: UUID
    shop_id: UUID
    supplier_id: UUID
    reference: Optional[str] = None
    status: str
    ordered_at: Optional[datetime] = None
    received_at: Optional[datetime] = None
    total_amount: Decimal
    amount_paid: Decimal
    notes: Optional[str] = None
    created_by: Optional[UUID] = None
    items: list[PurchaseItemRead] = []   # ← chargement eager via lazy="selectin"

    model_config = ConfigDict(from_attributes=True)


# NOUVEAU : pour la réception avec ajustement
class PurchaseItemReceive(BaseModel):
    id: UUID                          # id du PurchaseItem
    received_quantity: Decimal = Field(..., ge=0)


class PurchaseReceiveRequest(BaseModel):
    items: list[PurchaseItemReceive]