from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, selectinload
from uuid import UUID

from app.core.database.dependancies import get_db
from app.sales.models import SalesOrder, OrderItem
from app.sales.schema import PublicInvoiceRead
from app.entreprise.models import Entreprise
from app.shop.models import Shop
from app.customers.models import Customer
from app.users.model import APPUser

router = APIRouter(prefix="/public", tags=["public"])


@router.get("/facture/{order_id}", response_model=PublicInvoiceRead)
def get_public_invoice(order_id: UUID, db: Session = Depends(get_db)):
    """
    Route PUBLIQUE : permet à un client de consulter sa facture.
    Renvoie toutes les infos nécessaires (entreprise, boutique, client, vendeur).
    """
    order = (
        db.query(SalesOrder)
        .options(
            selectinload(SalesOrder.items).selectinload(OrderItem.product),
            selectinload(SalesOrder.payments),
        )
        .filter(SalesOrder.id == order_id)
        .filter(SalesOrder.deleted_at.is_(None))
        .first()
    )

    if order is None:
        raise HTTPException(404, "Facture introuvable")

    # Récupération des données annexes
    enterprise = db.query(Entreprise).filter(Entreprise.id == order.entreprise_id).first()
    shop = db.query(Shop).filter(Shop.id == order.shop_id).first()
    customer = db.query(Customer).filter(Customer.id == order.customer_id).first() if order.customer_id else None
    seller = db.query(APPUser).filter(APPUser.id == order.sold_by).first() if order.sold_by else None

    # Construction de la réponse
    res = PublicInvoiceRead.model_validate(order)
    
    if enterprise:
        res.enterprise_name = enterprise.name
        res.enterprise_address = enterprise.address
        res.enterprise_phone = enterprise.phone_number
        res.enterprise_email = enterprise.email
        res.enterprise_niu = enterprise.niu
        res.enterprise_logo_url = enterprise.logo_url
        res.enterprise_legal_mention = enterprise.legal_mention

    if shop:
        res.shop_name = shop.name
        res.shop_ville = shop.ville

    if customer:
        res.customer_name = customer.name
        res.customer_niu = customer.niu
    else:
        res.customer_name = "Client passage"

    if seller:
        res.sold_by_name = seller.name

    return res