from uuid import UUID
from decimal import Decimal
from datetime import datetime, timezone
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.customers.customer_repository import CustomerRepository
from app.products.product_repository import ProductRepository
from app.sales.models import SalesOrder, OrderItem
from app.sales.sales_repository import SalesRepository
from app.sales.schema import SalesOrderCreate, SalesOrderUpdate
from app.shop.shop_repository import ShopRepository
from app.stock_movements.schema import MovementType
from app.stock_movements.stock_movement_services import StockService


class SalesService:
    """Orchestrateur du cycle de vie d'une vente.
    
    ANALOGIE : la caisse du supermarche.
    - create  : le caissier ouvre un panier, scanne les articles
    - update  : il modifie le panier (retire un article, change une quantite)
    - confirm : il valide -> LE STOCK SORT (mouvements 'sale')
    
    SCOPE SPRINT 6 : draft -> confirmed uniquement. Les paiements et
    l'annulation viendront au Sprint 7.
    """

    def __init__(self, db: Session):
        self.db = db
        self.repo = SalesRepository(db)
        self.shop_repo = ShopRepository(db)
        self.product_repo = ProductRepository(db)
        self.customer_repo = CustomerRepository(db)
        self.stock_service = StockService(db)

    def create(self, data: SalesOrderCreate, entreprise_id: UUID, sold_by: UUID) -> SalesOrder:
        """Cree une vente en statut 'draft' (panier en cours).
        
        Aucun mouvement de stock n'est cree ici.
        Le stock ne sortira qu'au confirm.
        
        ANALOGIE : le caissier ouvre un ticket de caisse, scanne
        les articles, mais n'a pas encore valide.
        """
        # 1. Verifie que la boutique existe dans l'entreprise
        if self.shop_repo.get_by_id(data.shop_id, entreprise_id) is None:
            raise HTTPException(404, "Boutique introuvable")
        
        # 2. Verifie le client (optionnel)
        if data.customer_id is not None:
            if self.customer_repo.get_by_id(data.customer_id, entreprise_id) is None:
                raise HTTPException(404, "Client introuvable")
        
        # 3. Verifie que TOUS les produits existent dans l'entreprise
        # ET copie leur unit_cost actuel (purchase_price)
        # ANALOGIE : le caissier scanne chaque article. Le systeme copie
        # le prix de vente affiche EN RAYON (client) et le cout d'achat
        # du produit (interne, pour le benefice).
        items_data = []
        subtotal = Decimal("0")
        
        for item_input in data.items:
            product = self.product_repo.get_by_id(item_input.product_id, entreprise_id)
            if product is None:
                raise HTTPException(404, f"Produit introuvable: {item_input.product_id}")
            
            # Calcule line_total = (qty * unit_price) - discount
            line_total = (item_input.quantity * item_input.unit_price) - item_input.discount_amount
            if line_total < 0:
                raise HTTPException(400, "line_total ne peut pas etre negatif (remise trop elevee)")
            
            items_data.append({
                "product_id": product.id,
                "quantity": item_input.quantity,
                "unit_price": item_input.unit_price,
                "unit_cost": product.purchase_price,   # ← COPIE du cout actuel
                "discount_amount": item_input.discount_amount,
                "line_total": line_total,
            })
            subtotal += line_total
        
        # 4. Calcule total_amount = subtotal - discount_global + tax
        total_amount = subtotal - data.discount_amount + data.tax_amount
        if total_amount < 0:
            raise HTTPException(400, "total_amount ne peut pas etre negatif")
        
        # 5. Cree la vente en draft
        order = SalesOrder(
            entreprise_id=entreprise_id,
            shop_id=data.shop_id,
            customer_id=data.customer_id,
            order_number=self.repo.next_order_number(data.shop_id, entreprise_id),
            status="draft",
            subtotal=subtotal,
            discount_amount=data.discount_amount,
            tax_amount=data.tax_amount,
            total_amount=total_amount,
            amount_paid=Decimal("0"),
            sold_by=sold_by,
        )
        self.db.add(order)
        self.db.flush()   # get order.id pour lier les items
        
        # 6. Cree les items
        for item_data in items_data:
            self.db.add(OrderItem(
                entreprise_id=entreprise_id,
                order_id=order.id,
                **item_data,
            ))
        
        self.db.commit()
        self.db.refresh(order)
        return order

    def update(self, order_id: UUID, entreprise_id: UUID, data: SalesOrderUpdate) -> SalesOrder:
        """Modifie une vente en draft uniquement.
        
        En confirmed/paid/partially_paid : le stock est deja sorti,
        la vente est figeable. Pour annuler, il faudra un mouvement
        inverse (Sprint 7).
        """
        order = self.repo.get_by_id(order_id, entreprise_id)
        if order is None:
            raise HTTPException(404, "Vente introuvable")
        if order.status != "draft":
            raise HTTPException(400, f"Impossible de modifier une vente en statut '{order.status}'")
        
        # Mise a jour du client (si fourni)
        if data.customer_id is not None:
            if self.customer_repo.get_by_id(data.customer_id, entreprise_id) is None:
                raise HTTPException(404, "Client introuvable")
            order.customer_id = data.customer_id
        
        # Mise a jour des items (si fournis, on remplace tous)
        if data.items is not None:
            if len(data.items) == 0:
                raise HTTPException(400, "Une vente doit avoir au moins un produit")
            
            # Supprime les anciens items
            order.items.clear()
            
            # Cree les nouveaux
            subtotal = Decimal("0")
            for item_input in data.items:
                product = self.product_repo.get_by_id(item_input.product_id, entreprise_id)
                if product is None:
                    raise HTTPException(404, f"Produit introuvable: {item_input.product_id}")
                
                line_total = (item_input.quantity * item_input.unit_price) - item_input.discount_amount
                if line_total < 0:
                    raise HTTPException(400, "line_total negatif")
                
                order.items.append(OrderItem(
                    entreprise_id=entreprise_id,
                    order_id=order.id,
                    product_id=product.id,
                    quantity=item_input.quantity,
                    unit_price=item_input.unit_price,
                    unit_cost=product.purchase_price,   # recopie le cout actuel
                    discount_amount=item_input.discount_amount,
                    line_total=line_total,
                ))
                subtotal += line_total
            
            order.subtotal = subtotal
        
        # Mise a jour des remises/taxes si fournies
        if data.discount_amount is not None:
            order.discount_amount = data.discount_amount
        if data.tax_amount is not None:
            order.tax_amount = data.tax_amount
        
        # Recalcule total
        order.total_amount = order.subtotal - order.discount_amount + order.tax_amount
        if order.total_amount < 0:
            raise HTTPException(400, "total_amount negatif")
        
        self.db.commit()
        self.db.refresh(order)
        return order

    def confirm(self, order_id: UUID, entreprise_id: UUID, current_user: UUID) -> SalesOrder:
        """Valide une vente draft. C'EST ICI QUE LE STOCK SORT.
        
        ANALOGIE : le caissier appuie sur "valider" apres avoir scanne
        tous les articles. C'est a ce moment que :
          1. On verifie qu'il y a assez de stock pour CHAQUE produit
          2. On sort le stock (mouvements 'sale' negatifs)
          3. La vente passe en 'confirmed'
        
        ATOMICITE : si un produit n'a pas assez de stock, TOUT est annule
        (aucun mouvement cree, statut reste draft). Meme logique que
        PurchaseService.receive.
        """
        order = self.repo.get_by_id(order_id, entreprise_id)
        if order is None:
            raise HTTPException(404, "Vente introuvable")
        if order.status != "draft":
            raise HTTPException(
                400,
                f"Impossible de confirmer une vente en statut '{order.status}'. "
                "Seul 'draft' peut etre confirme.",
            )
        if not order.items:
            raise HTTPException(400, "Une vente sans produits ne peut pas etre confirmee")
        
        # === VERIFICATION DU STOCK (avant tout mouvement) ===
        # ANALOGIE : le caissier regarde s'il reste assez de Coca en rayon
        # avant d'encaisser.
        for item in order.items:
            stock_rows = self.stock_service.get_stock(
                order.shop_id, entreprise_id, item.product_id
            )
            available = Decimal("0")
            if stock_rows:
                available = stock_rows[0]["quantity"]
            
            if available < item.quantity:
                # Stock insuffisant : on refuse AVANT de toucher au stock
                product = self.product_repo.get_by_id(item.product_id, entreprise_id)
                product_name = product.name if product else str(item.product_id)
                raise HTTPException(
                    400,
                    f"Stock insuffisant pour '{product_name}': "
                    f"disponible={available}, demande={item.quantity}",
                )
        
        # === TRANSACTION ATOMIQUE : sortie de stock + statut ===
        try:
            for item in order.items:
                # Cree le mouvement de stock (sortie negative)
                self.stock_service.create_movement(
                    entreprise_id=entreprise_id,
                    shop_id=order.shop_id,
                    product_id=item.product_id,
                    movement_type=MovementType.sale,
                    quantity=-item.quantity,    # NEGATIVE (sortie)
                    unit_cost=item.unit_cost,   # cout copie a la creation (benefice futur)
                    reference_type="sales_order",
                    reference_id=order.id,
                    created_by=current_user,
                    commit=False,               # pas de commit par ligne
                )
            
            # Toutes les lignes OK : on valide le statut
            order.status = "confirmed"
            order.confirmed_at = datetime.now(timezone.utc)
            self.db.commit()
            self.db.refresh(order)
            return order
        
        except Exception:
            # Si une ligne plante, on annule TOUT
            self.db.rollback()
            raise

    def get_by_id(self, order_id: UUID, entreprise_id: UUID) -> SalesOrder:
        order = self.repo.get_by_id(order_id, entreprise_id)
        if order is None:
            raise HTTPException(404, "Vente introuvable")
        return order

    def list_all(self, entreprise_id: UUID, **filters):
        return self.repo.list_all(entreprise_id, **filters)