from sqlalchemy import Column, String, Numeric, DateTime, ForeignKey, UniqueConstraint, Index,func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.core.database.connection import Base
from app.core.models import BaseModelMixin, TenantMixin


class SalesOrder(BaseModelMixin, TenantMixin, Base):
    """
    En-tete d'une vente (le ticket de caisse).
    
    ANALOGIE : le ticket de caisse.
    - draft          : le panier est en cours (caissier scanne les articles)
    - confirmed      : le panier est valide -> LE STOCK SORT ICI
    - partially_paid : des paiements partiels ont ete recus
    - paid           : totalement paye (statut terminal)
    - cancelled      : annule (si deja confirme -> mouvements inverses)
    
    RELATION : 1 SalesOrder -> N OrderItem (lignes) et N Payment (paiements)
    """
    __tablename__ = "sales_orders"

    shop_id = Column(
        UUID(as_uuid=True),
        ForeignKey("shops.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    customer_id = Column(
        UUID(as_uuid=True),
        # SET NULL : si le client est supprime, la vente reste
        # (historique comptable doit rester, juste sans client identifie)
        ForeignKey("customers.id", ondelete="SET NULL"),
        nullable=True,   # client passage autorise
        index=True,
    )
    
    # Numero de commande auto-genere par shop (ex: SO-2026-0001)
    # Unique par (shop_id, order_number) : deux boutiques peuvent avoir
    # "SO-0001", mais pas la meme boutique deux fois.
    order_number = Column(String(50), nullable=False, index=True)
    
    # Status : draft -> confirmed -> partially_paid -> paid
    #          (draft/confirmed -> cancelled)
    status = Column(String(20), nullable=False, default="draft", index=True)
    
    # Montants calcules cote serveur (jamais du body client)
    subtotal = Column(Numeric(12, 2), nullable=False, default=0)         # somme des line_total
    discount_amount = Column(Numeric(12, 2), nullable=False, default=0)  # remise globale
    tax_amount = Column(Numeric(12, 2), nullable=False, default=0)       # TVA (optionnel)
    total_amount = Column(Numeric(12, 2), nullable=False, default=0)     # subtotal - discount + tax
    amount_paid = Column(Numeric(12, 2), nullable=False, default=0)      # SUM des payments confirmed
    # Référence du devis d'origine (si la vente vient d'une proforma)
    source_quote_number = Column(String(50), nullable=True)
    sold_by = Column(
        UUID(as_uuid=True),
        ForeignKey("app_users.id", ondelete="SET NULL"),
        nullable=True,
    )
    
    # Date de confirmation (remplie au moment du confirm)
    # C'est cette date qui est utilisee pour les rapports (Sprint 13)
    confirmed_at = Column(DateTime(timezone=True), nullable=True)
    
    # Relations
    items = relationship(
        "OrderItem",
        back_populates="sales_order",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    payments = relationship(
        "Payment",
        back_populates="sales_order",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    
    __table_args__ = (
        # Un shop ne peut pas avoir deux ventes avec le meme numero
        UniqueConstraint("shop_id", "order_number", name="uq_sales_order_number_per_shop"),
        # Index pour les rapports par shop + statut
        Index("ix_sales_orders_shop_status", "shop_id", "status"),
    )


class OrderItem(BaseModelMixin, TenantMixin, Base):
    """
    Une ligne de vente.
    
    ANALOGIE : "3 bouteilles de Coca a 500 XAF = 1500 XAF" est une ligne.
    
    REGLE CRITIQUE : unit_price et unit_cost sont COPIES au moment de la vente.
    Si le produit change de prix demain, cette ligne garde les prix d'aujourd'hui.
    C'est indispensable pour le calcul du benefice (Sprint 7).
    """
    __tablename__ = "order_items"

    order_id = Column(
        UUID(as_uuid=True),
        ForeignKey("sales_orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_id = Column(
        UUID(as_uuid=True),
        ForeignKey("products.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    
    # Quantite vendue (positive : on vend, on ne rend pas)
    quantity = Column(Numeric(12, 3), nullable=False)
    
    # Prix de vente au moment de la vente (copie)
    unit_price = Column(Numeric(12, 2), nullable=False)
    
    # Cout d'achat au moment de la vente (copie) -- pour le benefice
    # C'est le purchase_price du produit au moment du confirm.
    unit_cost = Column(Numeric(12, 2), nullable=False)
    
    # Remise sur la ligne (optionnel)
    discount_amount = Column(Numeric(12, 2), nullable=False, default=0)
    
    # line_total = (quantity * unit_price) - discount_amount
    line_total = Column(Numeric(12, 2), nullable=False)
    # AJOUT : relation vers Product pour accéder au nom/sku
    product = relationship("Product")
    returned_quantity = 0 
    sales_order = relationship("SalesOrder", back_populates="items")

    @property
    def product_name(self):
        return self.product.name if self.product else "—"

    @property
    def product_sku(self):
        return self.product.sku if self.product else "—"

        # Attribut de classe (non persisté en base), utilisé pour stocker temporairement
    # la quantité déjà retournée (calculée dans le service)
    returned_quantity = 0
class Payment(BaseModelMixin, TenantMixin, Base):
    """
    Un paiement sur une vente.
    
    ANALOGIE : un ticket de paiement separe.
    Si le client paie 2000 cash puis 3000 par Mobile Money,
    ca fait 2 lignes Payment pour la meme vente.
    
    STATUTS :
    - pending   : en cours (Mobile Money en attente de confirmation)
    - confirmed : recu (cash immediat, MoMo confirme)
    - failed    : echoue (MoMo refuse)
    """
    __tablename__ = "payments"

    shop_id = Column(
        UUID(as_uuid=True),
        ForeignKey("shops.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    order_id = Column(
        UUID(as_uuid=True),
        ForeignKey("sales_orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    
    # Methode : cash, mtn_momo, orange_money, bank, other
    # String (pas Enum) pour la souplesse
    method = Column(String(50), nullable=False)
    
    amount = Column(Numeric(12, 2), nullable=False)
    
    # Reference externe (numero de transaction MoMo, etc.)
    provider_ref = Column(String(100), nullable=True)
    
    # Status : pending, confirmed, failed
    status = Column(String(20), nullable=False, default="pending", index=True)
    
    paid_at = Column(DateTime(timezone=True), nullable=True)
    received_by = Column(
        UUID(as_uuid=True),
        ForeignKey("app_users.id", ondelete="SET NULL"),
        nullable=True,
    )
    
    sales_order = relationship("SalesOrder", back_populates="payments")