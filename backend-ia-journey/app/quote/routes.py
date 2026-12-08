from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, selectinload
from uuid import UUID
from app.core.database.dependancies import get_db, get_current_entreprise, require_roles
from app.users.schema import RoleEnum
from app.users.model import APPUser
from app.quote.models import Quote, QuoteItem
from app.quote.schemas import QuoteCreate, QuoteRead
from datetime import datetime, timezone

router = APIRouter(prefix="/quotes", tags=["quotes"])

@router.post("", response_model=QuoteRead, status_code=201)
def create_quote(data: QuoteCreate, entreprise_id: UUID = Depends(get_current_entreprise), current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager, RoleEnum.cashier)), db: Session = Depends(get_db)):
    # Générer un numéro de devis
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
def list_quotes(entreprise_id: UUID = Depends(get_current_entreprise), db: Session = Depends(get_db)):
    return db.query(Quote).filter(Quote.entreprise_id == entreprise_id).order_by(Quote.created_at.desc()).all()

@router.get("", response_model=list[QuoteRead])
def list_quotes(
    entreprise_id: UUID = Depends(get_current_entreprise),
    db: Session = Depends(get_db),
):
    return (
        db.query(Quote)
        .options(selectinload(Quote.items))
        .filter(Quote.entreprise_id == entreprise_id)
        .order_by(Quote.created_at.desc())
        .all()
    )