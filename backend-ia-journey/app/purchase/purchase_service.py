from uuid import UUID
from decimal import Decimal
from datetime import datetime, timezone
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.purchase.schema import PurchaseCreate, PurchaseUpdate, PurchaseReceiveRequest

from app.purchase.models import Purchase, PurchaseItem
from app.purchase.purchase_repository import PurchaseRepository
from app.purchase.schema import PurchaseCreate, PurchaseUpdate
from app.products.product_repository import ProductRepository
from app.shop.shop_repository import ShopRepository
from app.stock_movements.schema import MovementType
from app.stock_movements.stock_movement_services import StockService
from app.suppliers.suppliers_repository import SupplierRepository


class PurchaseService:
    """Orchestrateur du cycle de vie d'un achat.
    
    ANALOGIE : c'est le gerant du restaurant.
    - Il remplit le bon (draft)
    - Il l'envoie au fournisseur (ordered)
    - Il recoit le camion et signe (received) -> LE STOCK ENTRE ICI
    - Il peut annuler avant reception (cancelled)
    
    REGLE CRITIQUE : le stock n'est modifie QU'A LA RECEPTION.
    En draft ou ordered, aucun mouvement de stock n'existe.
    """

    def __init__(self, db: Session):
        self.db = db
        self.repo = PurchaseRepository(db)
        self.shop_repo = ShopRepository(db)
        self.supplier_repo = SupplierRepository(db)
        self.product_repo = ProductRepository(db)
        self.stock_service = StockService(db)

    def create(self, data: PurchaseCreate, entreprise_id: UUID, created_by: UUID) -> Purchase:
        """Cree un achat en statut 'draft'.
        
        Aucun mouvement de stock n'est cree ici.
        Le stock n'entre qu'a la reception (methode receive).
        """
        # 1. Verifie que shop et supplier existent DANS l'entreprise
        if self.shop_repo.get_by_id(data.shop_id, entreprise_id) is None:
            raise HTTPException(404, "Boutique introuvable")
        if self.supplier_repo.get_by_id(data.supplier_id, entreprise_id) is None:
            raise HTTPException(404, "Fournisseur introuvable")
        
        # 2. Verifie que tous les produits existent DANS l'entreprise
        for item in data.items:
            if self.product_repo.get_by_id(item.product_id, entreprise_id) is None:
                raise HTTPException(404, f"Produit introuvable: {item.product_id}")
        
        # 3. Cree le purchase en draft (total_amount = 0 pour l'instant)
        purchase = Purchase(
            entreprise_id=entreprise_id,
            shop_id=data.shop_id,
            supplier_id=data.supplier_id,
            reference=data.reference,
            notes=data.notes,
            status="draft",
            total_amount=Decimal("0"),
            amount_paid=Decimal("0"),
            created_by=created_by,
        )
        self.db.add(purchase)
        self.db.flush()  # get purchase.id (necessaire pour lier les items)
        
        # 4. Cree les items et calcule total_amount
        # ANALOGIE : pour chaque ligne du bon ("10 sacs a 5000"),
        # on calcule line_total (= 50 000) et on l'ajoute au total.
        total = Decimal("0")
        for item_data in data.items:
            line_total = item_data.quantity * item_data.unit_cost
            item = PurchaseItem(
                entreprise_id=entreprise_id,
                purchase_id=purchase.id,
                product_id=item_data.product_id,
                quantity=item_data.quantity,
                unit_cost=item_data.unit_cost,
                line_total=line_total,
            )
            self.db.add(item)
            total += line_total
        
        purchase.total_amount = total
        self.db.commit()
        self.db.refresh(purchase)
        return purchase

    def update(self, purchase_id: UUID, entreprise_id: UUID, data: PurchaseUpdate) -> Purchase:
        """Modifie un achat. Possible SEULEMENT en statut draft.
        
        En 'ordered' : le bon est chez le fournisseur, on ne change plus.
        En 'received' : la marchandise est en stock, on ne change plus.
        """
        purchase = self.repo.get_by_id(purchase_id, entreprise_id)
        if purchase is None:
            raise HTTPException(404, "Achat introuvable")
        if purchase.status != "draft":
            raise HTTPException(400, f"Impossible de modifier un achat en statut '{purchase.status}'")
        
        # Mise a jour des champs simples
        if data.reference is not None:
            purchase.reference = data.reference
        if data.notes is not None:
            purchase.notes = data.notes
        
        # Remplacement des items (si fournis)
        if data.items is not None:
            if len(data.items) == 0:
                raise HTTPException(400, "Un achat doit avoir au moins un produit")
            
            # Verifie les produits
            for item_data in data.items:
                if self.product_repo.get_by_id(item_data.product_id, entreprise_id) is None:
                    raise HTTPException(404, f"Produit introuvable: {item_data.product_id}")
            
            # Supprime les anciens items (cascade delete-orphan)
            purchase.items.clear()
            
            # Cree les nouveaux
            total = Decimal("0")
            for item_data in data.items:
                line_total = item_data.quantity * item_data.unit_cost
                purchase.items.append(PurchaseItem(
                    entreprise_id=entreprise_id,
                    purchase_id=purchase.id,
                    product_id=item_data.product_id,
                    quantity=item_data.quantity,
                    unit_cost=item_data.unit_cost,
                    line_total=line_total,
                ))
                total += line_total
            
            purchase.total_amount = total
        
        self.db.commit()
        self.db.refresh(purchase)
        return purchase

    def order(self, purchase_id: UUID, entreprise_id: UUID) -> Purchase:
        """Transition draft -> ordered.
        
        Le bon est envoye au fournisseur. Pas de mouvement de stock.
        """
        purchase = self.repo.get_by_id(purchase_id, entreprise_id)
        if purchase is None:
            raise HTTPException(404, "Achat introuvable")
        if purchase.status != "draft":
            raise HTTPException(400, f"Impossible de commander un achat en statut '{purchase.status}'")
        if not purchase.items:
            raise HTTPException(400, "Un achat sans produits ne peut pas etre commande")
        
        purchase.status = "ordered"
        purchase.ordered_at = datetime.now(timezone.utc)
        self.db.commit()
        self.db.refresh(purchase)
        return purchase

    def receive(
    self,
    purchase_id: UUID,
    entreprise_id: UUID,
    data: PurchaseReceiveRequest,
    current_user: UUID,
) -> Purchase:
        """
        Réceptionne un achat 'ordered' avec les quantités réellement livrées.
        
        Le fournisseur peut avoir livré MOINS que commandé (rupture, casse).
        On crée donc les mouvements de stock avec les quantités REÇUES,
        pas les quantités commandées.
        """
        purchase = self.repo.get_by_id(purchase_id, entreprise_id)
        if purchase is None:
            raise HTTPException(404, "Achat introuvable")

        if purchase.status != "ordered":
            raise HTTPException(
                400,
                f"Seul un achat en statut 'ordered' peut être réceptionné. "
                f"Statut actuel : '{purchase.status}'",
            )

        # Construit une map {purchase_item_id: received_quantity}
        received_map = {str(item.id): item.received_quantity for item in data.items}

        try:
            total_received_value = Decimal("0")

            for item in purchase.items:
                qty_received = received_map.get(str(item.id), Decimal("0"))

                # Si l'utilisateur n'a pas renseigné cette ligne, on considère 0 reçu
                if qty_received is None:
                    qty_received = Decimal("0")

                # Refuse de recevoir plus que commandé (sécurité)
                if qty_received > item.quantity:
                    raise HTTPException(
                        400,
                        f"Impossible de recevoir {qty_received} pour l'article "
                        f"{item.product_id} : commandé = {item.quantity}",
                    )

                # Met à jour la ligne (traçabilité)
                item.received_quantity = qty_received

                # Crée le mouvement de stock SEULEMENT si qty > 0
                if qty_received > 0:
                    self.stock_service.create_movement(
                        entreprise_id=entreprise_id,
                        shop_id=purchase.shop_id,
                        product_id=item.product_id,
                        movement_type=MovementType.purchase_receipt,
                        quantity=qty_received,       # ✅ quantités RÉELLES
                        unit_cost=item.unit_cost,
                        reference_type="purchase",
                        reference_id=purchase.id,
                        created_by=current_user,
                        commit=False,
                    )

                    # Met à jour le dernier prix d'achat du produit
                    product = self.product_repo.get_by_id(item.product_id, entreprise_id)
                    if product is not None:
                        product.purchase_price = item.unit_cost

                    total_received_value += qty_received * item.unit_cost

            # Met à jour le total_amount de l'achat (uniquement ce qui a été reçu)
            purchase.total_amount = total_received_value
            purchase.status = "received"
            purchase.received_at = datetime.now(timezone.utc)

            self.db.commit()
            self.db.refresh(purchase)
            return purchase

        except HTTPException:
            self.db.rollback()
            raise
        except Exception:
            self.db.rollback()
            raise

    def cancel(self, purchase_id: UUID, entreprise_id: UUID) -> Purchase:
        """Transition draft/ordered -> cancelled.
        
        Possible UNIQUEMENT avant reception.
        Pour annuler un achat 'received', il faut faire un
        retour fournisseur (mouvement 'supplier_return'), pas une annulation.
        """
        purchase = self.repo.get_by_id(purchase_id, entreprise_id)
        if purchase is None:
            raise HTTPException(404, "Achat introuvable")
        if purchase.status not in ("draft", "ordered"):
            raise HTTPException(
                400,
                f"Impossible d'annuler un achat en statut '{purchase.status}'. "
                "Un achat recu doit etre retourne au fournisseur via un mouvement supplier_return.",
            )
        
        purchase.status = "cancelled"
        self.db.commit()
        self.db.refresh(purchase)
        return purchase

    def list_all(self, entreprise_id: UUID, **filters):
        return self.repo.list_all(entreprise_id, **filters)

    def get_by_id(self, purchase_id: UUID, entreprise_id: UUID) -> Purchase:
        p = self.repo.get_by_id(purchase_id, entreprise_id)
        if p is None:
            raise HTTPException(404, "Achat introuvable")
        return p