from uuid import UUID
from decimal import Decimal,ROUND_HALF_UP
from datetime import datetime, timezone
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.customers.customer_repository import CustomerRepository
from app.entreprise.models import Entreprise
from app.products.product_repository import ProductRepository
from app.sales.models import Payment, SalesOrder, OrderItem
from app.sales.sales_repository import SalesRepository
from app.sales.schema import PaymentCreate, SalesOrderCreate, SalesOrderUpdate
from app.shop.shop_repository import ShopRepository
from app.stock_movements.schema import MovementType
from app.stock_movements.stock_movement_services import StockService


# Types de boutiques où le prix catalogue est strictement fixe (aucune négociation à la caisse)
FIXED_PRICE_BUSINESS_TYPES = {"pharmacy"}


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
        
        # Vérifie le type de boutique pour savoir si les prix sont strictement fixes (ex: pharmacie)
        entreprise = self.db.query(Entreprise).filter(Entreprise.id == entreprise_id).first()
        is_fixed_pricing = bool(entreprise and entreprise.business_type in FIXED_PRICE_BUSINESS_TYPES)

        # 3. Verifie que TOUS les produits existent dans l'entreprise
        # ET copie leur unit_cost actuel (purchase_price)
        items_data = []
        subtotal = Decimal("0")
        
        for item_input in data.items:
            product = self.product_repo.get_by_id(item_input.product_id, entreprise_id)
            if product is None:
                raise HTTPException(404, f"Produit introuvable: {item_input.product_id}")
            
            # RÈGLE MÉTIER + SÉCURITÉ :
            # - En pharmacie (prix fixes) : le prix unitaire doit être exactement le prix catalogue.
            # - Ailleurs (téléphones, quincaillerie...) : vente au-dessus du prix catalogue autorisée,
            #   mais prix inférieur bloqué (pour baisser, utiliser le champ Remise).
            if is_fixed_pricing:
                if item_input.unit_price != product.sale_price:
                    raise HTTPException(
                        400,
                        f"Les prix sont fixes pour ce type de boutique ({entreprise.business_type}). "
                        f"Le prix unitaire de '{product.name}' doit être exactement {product.sale_price} F.",
                    )
                unit_price = product.sale_price
            else:
                if item_input.unit_price < product.sale_price:
                    raise HTTPException(
                        400,
                        f"Le prix unitaire de '{product.name}' ({item_input.unit_price} F) "
                        f"ne peut pas être inférieur au prix catalogue ({product.sale_price} F). "
                        "Utilisez le champ Remise.",
                    )
                unit_price = item_input.unit_price
            line_total = (item_input.quantity * unit_price) - item_input.discount_amount
            if line_total < 0:
                raise HTTPException(400, "line_total ne peut pas etre negatif (remise trop elevee)")

            items_data.append({
                "product_id": product.id,
                "quantity": item_input.quantity,
                "unit_price": unit_price,
                "unit_cost": product.purchase_price,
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
            
            # Vérifie le type de boutique pour savoir si les prix sont strictement fixes (ex: pharmacie)
            entreprise = self.db.query(Entreprise).filter(Entreprise.id == entreprise_id).first()
            is_fixed_pricing = bool(entreprise and entreprise.business_type in FIXED_PRICE_BUSINESS_TYPES)

            # Supprime les anciens items
            order.items.clear()
            
            # Cree les nouveaux
            subtotal = Decimal("0")
            for item_input in data.items:
                product = self.product_repo.get_by_id(item_input.product_id, entreprise_id)
                if product is None:
                    raise HTTPException(404, f"Produit introuvable: {item_input.product_id}")

                if is_fixed_pricing:
                    if item_input.unit_price != product.sale_price:
                        raise HTTPException(
                            400,
                            f"Les prix sont fixes pour ce type de boutique ({entreprise.business_type}). "
                            f"Le prix unitaire de '{product.name}' doit être exactement {product.sale_price} F.",
                        )
                    unit_price = product.sale_price
                else:
                    if item_input.unit_price < product.sale_price:
                        raise HTTPException(
                            400,
                            f"Le prix unitaire de '{product.name}' ({item_input.unit_price} F) "
                            f"ne peut pas être inférieur au prix catalogue ({product.sale_price} F). "
                            "Utilisez le champ Remise."
                        )
                    unit_price = item_input.unit_price
                line_total = (item_input.quantity * unit_price) - item_input.discount_amount
                if line_total < 0:
                    raise HTTPException(400, "line_total negatif")
                
                order.items.append(OrderItem(
                    entreprise_id=entreprise_id,
                    order_id=order.id,
                    product_id=product.id,
                    quantity=item_input.quantity,
                    unit_price=unit_price,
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
        # Calculer les retours déjà effectués pour cette vente
        from app.stock_movements.models import StockMovement
        from sqlalchemy import func
        
        returns = self.db.query(
            StockMovement.product_id,
            func.sum(StockMovement.quantity).label('qty')
        ).filter(
            StockMovement.reference_id == order.id,
            StockMovement.movement_type == "customer_return"
        ).group_by(StockMovement.product_id).all()
        
        returns_map = {str(r.product_id): float(r.qty) for r in returns}
        
        for item in order.items:
            item.returned_quantity = returns_map.get(str(item.product_id), 0.0)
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
    def return_items(self, order_id: UUID, entreprise_id: UUID, data, current_user: UUID):
            """Gère le retour partiel d'articles d'une vente."""
            order = self.get_by_id(order_id, entreprise_id)
            
            if order.status in ("draft", "cancelled"):
                raise HTTPException(400, "Impossible de retourner des articles sur une vente non validée ou annulée.")

            try:
                total_refund_amount = Decimal("0")

                for return_item in data.items:
                    # Trouver l'article dans la vente
                    order_item = next((i for i in order.items if i.product_id == return_item.product_id), None)
                    if not order_item:
                        raise HTTPException(400, f"Produit {return_item.product_id} introuvable dans cette vente.")
                    
                    # Vérifier la quantité max
                    max_returnable = Decimal(str(order_item.quantity)) - Decimal(str(order_item.returned_quantity))
                    if return_item.quantity > max_returnable:
                        raise HTTPException(400, f"Quantité de retour trop élevée. Maximum : {max_returnable}")

                    # 1. Créer le mouvement de stock (entrée)
                    self.stock_service.create_movement(
                        entreprise_id=entreprise_id,
                        shop_id=order.shop_id,
                        product_id=return_item.product_id,
                        movement_type=MovementType.customer_return,
                        quantity=return_item.quantity,
                        unit_cost=order_item.unit_cost,
                        reference_type="sales_return",
                        reference_id=order.id,
                        reason=data.reason,
                        created_by=current_user,
                        commit=False,
                    )

                    # 2. Calculer le montant à rembourser
                    refund_value = return_item.quantity * order_item.unit_price
                    total_refund_amount += refund_value

                    # Mettre à jour le returned_quantity en mémoire
                    #order_item.returned_quantity += return_item.quantity
                    order_item.returned_quantity = float(order_item.returned_quantity or 0) + float(return_item.quantity)
                    # 3. Mettre à jour les totaux de la vente (Chiffre d'affaires)
                    order.subtotal -= total_refund_amount
                    order.total_amount -= total_refund_amount
                    
                if order.total_amount < 0:
                    order.total_amount = Decimal("0")

                # 4. Si le client avait déjà payé, on enregistre le remboursement (paiement négatif)
                if total_refund_amount > 0 and order.amount_paid > 0:
                    refund_to_pay = min(total_refund_amount, order.amount_paid)
                    
                    # Créer un paiement négatif (sortie de caisse)
                    refund_payment = Payment(
                        entreprise_id=entreprise_id,
                        shop_id=order.shop_id,
                        order_id=order.id,
                        method="cash", 
                        amount=-refund_to_pay, 
                        status="confirmed",
                        paid_at=datetime.now(timezone.utc),
                        received_by=current_user
                    )
                    self.db.add(refund_payment)
                    order.amount_paid -= refund_to_pay

                self.db.commit()
                self.db.refresh(order)
                return order

            except Exception:
                self.db.rollback()
                raise
    #cancel pour annuler la vente
    def cancel(self, order_id: UUID, entreprise_id: UUID, current_user: UUID, reason: str = "Annulation manuelle",user_role=None):
        order = self.get_by_id(order_id, entreprise_id) # Utilise get_by_id pour avoir les retours
        
        if order.status == "cancelled":
            raise HTTPException(400, "Vente déjà annulée")

        # Sécurité : un caissier ne peut pas annuler une vente déjà payée (même partiellement)
        from app.users.schema import RoleEnum
        if user_role == RoleEnum.cashier and float(order.amount_paid) > 0:
            raise HTTPException(
                403,
                "Seul un gérant ou propriétaire peut annuler une vente déjà payée.",
            )
        try:
            # 1. Remettre le stock (uniquement la quantité RESTANTE)
            for item in order.items:
                qty_to_return = float(item.quantity) - item.returned_quantity
                
                if qty_to_return > 0:
                    self.stock_service.create_movement(
                        entreprise_id=entreprise_id,
                        shop_id=order.shop_id,
                        product_id=item.product_id,
                        movement_type=MovementType.customer_return,
                        quantity=qty_to_return,
                        unit_cost=item.unit_cost,
                        reference_type="sales_order_cancel",
                        reference_id=order.id,
                        reason=reason,
                        created_by=current_user,
                        commit=False,
                    )
            
            # 2. Remboursement (paiement négatif) si la vente était payée
            if float(order.amount_paid) > 0:
                from app.sales.models import Payment
                from datetime import datetime, timezone
                refund = Payment(
                    entreprise_id=entreprise_id,
                    shop_id=order.shop_id,
                    order_id=order.id,
                    method="cash", 
                    amount=-float(order.amount_paid), 
                    status="confirmed",
                    paid_at=datetime.now(timezone.utc),
                    received_by=current_user
                )
                self.db.add(refund)
            
            order.status = "cancelled"
            self.db.commit()
            self.db.refresh(order)
            return order
        except Exception:
            self.db.rollback()
            raise 

    # methode pour calculer le profit d'une vente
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