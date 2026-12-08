from sqlalchemy import Column, String, Numeric,DateTime, ForeignKey,Index
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.core.database.connection import Base
from app.core.models import BaseModelMixin, TenantMixin

class Purchase(BaseModelMixin, TenantMixin, Base):
    """
    En-tete d'un bon de commande fournisseur.
    
    ANALOGIE : c'est le bon papier.
    - draft     : on ecrit, on peut raturer
    - ordered   : on a envoye au fournisseur
    - received  : le camion est arrive, on a signe -> le stock entre
    - cancelled : on a change d'avis avant le camion
    
    RELATION : 1 Purchase -> N PurchaseItem (lignes)
    """
    __tablename__ = "purchases"

    shop_id = Column(
        UUID(as_uuid=True),
        ForeignKey("shops.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    supplier_id = Column(
        UUID(as_uuid=True),
        # RESTRICT : impossible de supprimer un fournisseur qui a des achats
        # (l'historique comptable doit rester). Soft-delete via supplier.deleted_at
        ForeignKey("suppliers.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    
    # Reference libre : numero de facture fournisseur, bon de livraison, etc.
    # Pas d'unicite : deux achats peuvent avoir la meme reference (ex: retour)
    reference = Column(String(100), nullable=True, index=True)
    
    # Status : draft -> ordered -> received (terminale)
    #          draft/ordered -> cancelled (terminale)
    # On utilise String (pas Enum natif) pour la souplesse (meme lecon qu'au Sprint 3)
    status = Column(String(20), nullable=False, default="draft", index=True)
    
    # Dates du cycle de vie (nullable tant que le statut n'est pas atteint)
    ordered_at = Column(DateTime(timezone=True), nullable=True)
    received_at = Column(DateTime(timezone=True), nullable=True)
    
    # Montants (calcules a la creation/modification, pas par le client)
    total_amount = Column(Numeric(12, 2), nullable=False, default=0)
    amount_paid = Column(Numeric(12, 2), nullable=False, default=0)
    
    notes = Column(String(500), nullable=True)
    created_by = Column(
        UUID(as_uuid=True),
        ForeignKey("app_users.id", ondelete="SET NULL"),
        nullable=True,
    )
    
    # Relation SQLAlchemy : purchase.items -> liste des PurchaseItem
    # cascade="all, delete-orphan" : si on supprime un purchase (hard), ses items disparaissent
    # lazy="selectin" : charge les items dans un 2e SELECT (evite le N+1)
    items = relationship(
        "PurchaseItem",
        back_populates="purchase",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    
    __table_args__ = (
        Index("ix_purchases_shop_status", "shop_id", "status"),
    )


class PurchaseItem(BaseModelMixin, TenantMixin, Base):
    """
    Une ligne du bon de commande.
    
    ANALOGIE : "10 sacs de riz a 5000 XAF" est une ligne.
    Un bon a plusieurs lignes (une par produit commande).
    
    REGLE : line_total est TOUJOURS quantity * unit_cost.
    Il est calcule a la creation/modification, jamais fourni par le client.
    """
    __tablename__ = "purchase_items"

    purchase_id = Column(
        UUID(as_uuid=True),
        ForeignKey("purchases.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_id = Column(
        UUID(as_uuid=True),
        ForeignKey("products.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    
    # Quantite commandee : positive (on commande du stock, pas l'inverse)
    quantity = Column(Numeric(12, 3), nullable=False)
    
    # Prix unitaire au moment de l'achat (copie, pas une reference).
    # Si le produit change de prix demain, cette ligne garde l'ancien prix.
    # C'est CRUCIAL pour la comptabilite : un achat de janvier ne change pas
    # parce qu'on a augmente le prix en mars.
    unit_cost = Column(Numeric(12, 2), nullable=False)
    
    # Montant de la ligne = quantity * unit_cost (calcule cote serveur)
    line_total = Column(Numeric(12, 2), nullable=False)
    received_quantity = Column(Numeric(12, 3), nullable=False, default=0)
    
    purchase = relationship("Purchase", back_populates="items")