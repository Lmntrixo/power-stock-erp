from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, selectinload
from uuid import UUID
from datetime import datetime, timezone
from app.core.database.dependancies import get_db, get_current_entreprise, require_roles
from app.users.schema import RoleEnum
from app.users.model import APPUser
from app.quote.models import Quote, QuoteItem
from app.quote.schemas import QuoteCreate, QuoteRead, QuoteStatusUpdate
from app.sales.models import SalesOrder, OrderItem
from app.sales.sales_repository import SalesRepository
from app.products.product_repository import ProductRepository

router = APIRouter(prefix="/quotes", tags=["quotes"])

@router.post("", response_model=QuoteRead, status_code=201)
def create_quote(data: QuoteCreate, entreprise_id: UUID = Depends(get_current_entreprise), current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager, RoleEnum.cashier)), db: Session = Depends(get_db)):
    count = db.query(Quote).filter(Quote.entreprise_id == entreprise_id).count()
    quote_number = f"DEV-{datetime.now().year}-{str(count + 1).zfill(4)}"
    
    total = sum((item.quantity * item.unit_price for item in data.items))
    
    quote = Quote(
        entreprise_id=entreprise_id,
        shop_id=data.shop_id,
        customer_id=data.customer_id,
        customer_name=data.customer_name,
        quote_number=quote_number,
        valid_until=data.valid_until,
        total_amount=total,
        status="draft",
        created_by=current_user.id
    )
    db.add(quote)
    db.flush()
    
    for item in data.items:
        db.add(QuoteItem(
            entreprise_id=entreprise_id,
            quote_id=quote.id,
            product_id=item.product_id,
            label=item.label,
            quantity=item.quantity,
            unit_price=item.unit_price,
            line_total=item.quantity * item.unit_price
        ))
    
    db.commit()
    db.refresh(quote)
    return quote


@router.get("", response_model=list[QuoteRead])
def list_quotes(
    shop_id: UUID | None = None,
    entreprise_id: UUID = Depends(get_current_entreprise),
    db: Session = Depends(get_db),
):
    query = db.query(Quote).options(selectinload(Quote.items)).filter(Quote.entreprise_id == entreprise_id)
    if shop_id:
        query = query.filter(Quote.shop_id == shop_id)
    return query.order_by(Quote.created_at.desc()).all()


@router.patch("/{quote_id}/status", response_model=QuoteRead)
def update_quote_status(
    quote_id: UUID,
    data: QuoteStatusUpdate,
    entreprise_id: UUID = Depends(get_current_entreprise),
    db: Session = Depends(get_db),
):
    quote = db.query(Quote).filter(Quote.id == quote_id, Quote.entreprise_id == entreprise_id).first()
    if not quote:
        raise HTTPException(404, "Devis introuvable")
    quote.status = data.status
    db.commit()
    db.refresh(quote)
    return quote


@router.post("/{quote_id}/convert", response_model=dict)
def convert_quote_to_sale(
    quote_id: UUID,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager, RoleEnum.cashier)),
    db: Session = Depends(get_db),
):
    quote = db.query(Quote).options(selectinload(Quote.items)).filter(Quote.id == quote_id, Quote.entreprise_id == entreprise_id).first()
    if not quote:
        raise HTTPException(404, "Devis introuvable")
    
    if quote.status == "converted" or quote.converted_order_id:
        raise HTTPException(400, "Ce devis a déjà été converti en vente.")

    # Vérifier que tous les articles ont un product_id (obligatoire pour le stock)
    for item in quote.items:
        if not item.product_id:
            raise HTTPException(400, f"Impossible de convertir : l'article '{item.label}' n'est pas lié à un produit du catalogue.")

    # Créer la vente en draft
    sales_repo = SalesRepository(db)
    product_repo = ProductRepository(db)
    
    order = SalesOrder(
        entreprise_id=entreprise_id,
        shop_id=quote.shop_id,
        customer_id=quote.customer_id,
        order_number=sales_repo.next_order_number(quote.shop_id, entreprise_id),
        status="draft",
        subtotal=quote.total_amount,
        discount_amount=0,
        tax_amount=0,
        total_amount=quote.total_amount,
        amount_paid=0,
        sold_by=current_user.id,
        source_quote_number=quote.quote_number, # ✅ AJOUT
    )
    db.add(order)
    db.flush()

    for q_item in quote.items:
        product = product_repo.get_by_id(q_item.product_id, entreprise_id)
        db.add(OrderItem(
            entreprise_id=entreprise_id,
            order_id=order.id,
            product_id=q_item.product_id,
            quantity=q_item.quantity,
            unit_price=q_item.unit_price,
            unit_cost=product.purchase_price if product else 0,
            discount_amount=0,
            line_total=q_item.line_total,
        ))

    # Mettre à jour le devis
    quote.status = "converted"
    quote.converted_order_id = order.id
    
    db.commit()
    db.refresh(quote)

    return {"message": "Devis converti avec succès", "sale_id": str(order.id)}