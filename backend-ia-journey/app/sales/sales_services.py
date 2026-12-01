from uuid import UUID
from decimal import Decimal,ROUND_HALF_UP
from datetime import datetime, timezone
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.customers.customer_repository import CustomerRepository
from app.products.product_repository import ProductRepository
from app.sales.models import Payment, SalesOrder, OrderItem
from app.sales.sales_repository import SalesRepository
from app.sales.schema import PaymentCreate, SalesOrderCreate, SalesOrderUpdate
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

####methodes pour le payement

    def add_payment(
        self,
        order_id: UUID,
        entreprise_id: UUID,
        data: PaymentCreate,
        received_by: UUID,
    ) -> Payment:
        """Ajoute un paiement et met a jour le statut de la vente.
        
        ANALOGIE : le client donne un billet de 5000, tu l'encaisses.
        Si c'etait le dernier paiement, la vente passe a 'paid'.
        
        REGLES :
        - Seule une vente 'confirmed' ou 'partially_paid' peut recevoir un paiement
            (pas de paiement sur draft/cancelled/paid)
        - Le montant ne peut pas depasser le reste a payer (decision D2 = A)
        - Le paiement est cree en statut 'confirmed' (decision D1 = A)
        - La vente passe a 'paid' si amount_paid >= total_amount
        """
        from app.sales.models import Payment
        from app.sales.schema import PaymentCreate
        from datetime import datetime, timezone
        
        order = self.repo.get_by_id(order_id, entreprise_id)
        if order is None:
            raise HTTPException(404, "Vente introuvable")
        
        # 1. Verifie le statut : on ne paie que sur une vente confirmee
        if order.status not in ("confirmed", "partially_paid"):
            raise HTTPException(
                400,
                f"Impossible d'ajouter un paiement sur une vente en statut '{order.status}'. "
                "Seuls 'confirmed' et 'partially_paid' sont payables.",
            )
        
        # 2. Verifie que le montant ne depasse pas le reste a payer (D2 = A)
        remaining = order.total_amount - order.amount_paid
        if data.amount > remaining:
            raise HTTPException(
                400,
                f"Montant superieur au reste a payer (reste={remaining}, recu={data.amount}). "
                "Encaissez le montant exact et rendez la monnaie manuellement.",
            )
        
        # 3. Cree le paiement en statut 'confirmed' (D1 = A)
        payment = self.repo.add_payment(order_id, entreprise_id, {
            "shop_id": order.shop_id,
            "method": data.method,
            "amount": data.amount,
            "provider_ref": data.provider_ref,
            "status": "confirmed",
            "paid_at": datetime.now(timezone.utc),
            "received_by": received_by,
        })
        
        # 4. Recalcule amount_paid et met a jour le statut
        order.amount_paid = self.repo.sum_confirmed_payments(order_id)
        
        if order.amount_paid >= order.total_amount:
            order.status = "paid"
        elif order.amount_paid > Decimal("0"):
            order.status = "partially_paid"
        # else : deja 'confirmed', on ne change rien
        
        self.db.commit()
        self.db.refresh(order)
        return payment

    #cancel pour annuler la vente

    def cancel(self, order_id: UUID, entreprise_id: UUID, current_user: UUID) -> SalesOrder:
        """Annule une vente.
        
        ANALOGIE : le client change d'avis (ou erreur de caisse).
        
        REGLES :
        - Si 'draft' : simple passage a 'cancelled' (aucun mouvement, aucun paiement)
        - Si 'confirmed'/'partially_paid' avec amount_paid=0 : 
            -> cree des mouvements 'customer_return' (annule la sortie de stock)
            -> statut 'cancelled'
        - Si 'paid' ou amount_paid>0 : REFUSE (remboursement manuel, decision D3 = A)
        
        ATOMICITE : comme confirm, tout ou rien.
        """
        order = self.repo.get_by_id(order_id, entreprise_id)
        if order is None:
            raise HTTPException(404, "Vente introuvable")
        
        if order.status == "cancelled":
            raise HTTPException(400, "Vente deja annulee")
        
        if order.status == "paid" or order.amount_paid > Decimal("0"):
            raise HTTPException(
                400,
                "Impossible d'annuler une vente avec paiements. "
                "Effectuez un remboursement manuel via la caisse.",
            )
        
        if order.status == "draft":
            # Cas simple : aucun mouvement n'a ete cree
            order.status = "cancelled"
            self.db.commit()
            self.db.refresh(order)
            return order
        
        # Cas 'confirmed' : on doit annuler les mouvements de stock
        # ANALOGIE : le client rapporte la marchandise, on la remet en rayon.
        try:
            for item in order.items:
                # Mouvement 'customer_return' (entree positive) : compense le 'sale' negatif
                self.stock_service.create_movement(
                    entreprise_id=entreprise_id,
                    shop_id=order.shop_id,
                    product_id=item.product_id,
                    movement_type=MovementType.customer_return,
                    quantity=item.quantity,           # POSITIVE (retour au stock)
                    unit_cost=item.unit_cost,
                    reference_type="sales_order_cancel",
                    reference_id=order.id,
                    reason=f"Annulation vente {order.order_number}",
                    created_by=current_user,
                    commit=False,
                )
            
            order.status = "cancelled"
            self.db.commit()
            self.db.refresh(order)
            return order
        
        except Exception:
            self.db.rollback()
            raise
    # methode pour calculer le profit d'une vente

    def cancel(self, order_id: UUID, entreprise_id: UUID, current_user: UUID) -> SalesOrder:
        """Annule une vente.
        
        ANALOGIE : le client change d'avis (ou erreur de caisse).
        
        REGLES :
        - Si 'draft' : simple passage a 'cancelled' (aucun mouvement, aucun paiement)
        - Si 'confirmed'/'partially_paid' avec amount_paid=0 : 
            -> cree des mouvements 'customer_return' (annule la sortie de stock)
            -> statut 'cancelled'
        - Si 'paid' ou amount_paid>0 : REFUSE (remboursement manuel, decision D3 = A)
        
        ATOMICITE : comme confirm, tout ou rien.
        """
        order = self.repo.get_by_id(order_id, entreprise_id)
        if order is None:
            raise HTTPException(404, "Vente introuvable")
        
        if order.status == "cancelled":
            raise HTTPException(400, "Vente deja annulee")
        
        if order.status == "paid" or order.amount_paid > Decimal("0"):
            raise HTTPException(
                400,
                "Impossible d'annuler une vente avec paiements. "
                "Effectuez un remboursement manuel via la caisse.",
            )
        
        if order.status == "draft":
            # Cas simple : aucun mouvement n'a ete cree
            order.status = "cancelled"
            self.db.commit()
            self.db.refresh(order)
            return order
        
        # Cas 'confirmed' : on doit annuler les mouvements de stock
        # ANALOGIE : le client rapporte la marchandise, on la remet en rayon.
        try:
            for item in order.items:
                # Mouvement 'customer_return' (entree positive) : compense le 'sale' negatif
                self.stock_service.create_movement(
                    entreprise_id=entreprise_id,
                    shop_id=order.shop_id,
                    product_id=item.product_id,
                    movement_type=MovementType.customer_return,
                    quantity=item.quantity,           # POSITIVE (retour au stock)
                    unit_cost=item.unit_cost,
                    reference_type="sales_order_cancel",
                    reference_id=order.id,
                    reason=f"Annulation vente {order.order_number}",
                    created_by=current_user,
                    commit=False,
                )
            
            order.status = "cancelled"
            self.db.commit()
            self.db.refresh(order)
            return order
        
        except Exception:
            self.db.rollback()
            raise

    def get_profit(self, order_id: UUID, entreprise_id: UUID) -> dict:
        """Calcule le benefice d'une vente.
        
        ANALOGIE : "combien j'ai gagne sur cette vente ?"
        
        On ne calcule le benefice que sur les ventes confirmees ou payees
        (draft : rien n'est vendu ; cancelled : rien n'a ete gagne).
        
        Formule :
        revenue = subtotal - discount_global
        cost    = SUM(unit_cost * quantity)
        profit  = revenue - cost
        """
        order = self.repo.get_by_id(order_id, entreprise_id)
        if order is None:
            raise HTTPException(404, "Vente introuvable")
        
        if order.status not in ("confirmed", "partially_paid", "paid"):
            raise HTTPException(
                400,
                f"Pas de benefice sur une vente en statut '{order.status}'",
            )
        
        revenue = (order.subtotal - order.discount_amount).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        cost = sum(
            (item.unit_cost * item.quantity for item in order.items),
            Decimal("0"),
        ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        profit = (revenue - cost).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        margin_percent = (
            (profit / revenue * Decimal("100")).quantize(Decimal("0.01"))
            if revenue > 0 else Decimal("0")
        )
        
        return {
            "order_id": order.id,
            "order_number": order.order_number,
            "revenue": revenue,
            "cost": cost,
            "profit": profit,
            "margin_percent": margin_percent,
        }