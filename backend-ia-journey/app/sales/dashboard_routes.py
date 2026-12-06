from uuid import UUID
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, desc
from sqlalchemy.orm import Session

from app.core.database.dependancies import get_db, get_current_entreprise, require_roles
from app.users.model import APPUser
from app.users.schema import RoleEnum
from app.sales.models import SalesOrder, OrderItem
from app.products.models import Product

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/stats")
def get_dashboard_stats(
    period: str = Query("today", pattern="^(today|week|month)$"),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    """Retourne les stats agregees : CA, benefice, ventes, top produits."""
    # 1. Calcule le debut de periode
    now = datetime.now(timezone.utc)
    if period == "today":
        start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    elif period == "week":
        start = now - timedelta(days=7)
    else:  # month
        start = now - timedelta(days=30)

    # 2. Recupere les ventes de la periode (confirmees ou payees, pas annulees)
    sales = (
        db.query(SalesOrder)
        .filter(SalesOrder.entreprise_id == entreprise_id)
        .filter(SalesOrder.status.in_(["paid", "partially_paid", "confirmed"]))
        .filter(SalesOrder.confirmed_at >= start)
        .filter(SalesOrder.deleted_at.is_(None))
        .all()
    )
    sales_count = len(sales)
    revenue = sum((Decimal(str(s.total_amount)) for s in sales), Decimal("0"))

    # 3. Calcule le benefice : revenue - SUM(cout_achat * qty)
    order_ids = [s.id for s in sales]
    if order_ids:
        cost_row = (
            db.query(func.sum(OrderItem.unit_cost * OrderItem.quantity))
            .filter(OrderItem.order_id.in_(order_ids))
            .scalar()
        )
        cost = Decimal(str(cost_row or 0))
    else:
        cost = Decimal("0")
    profit = revenue - cost

    # 4. Top 5 produits
    top_products = []
    if order_ids:
        rows = (
            db.query(
                Product.id.label("product_id"),
                Product.name.label("name"),
                func.sum(OrderItem.quantity).label("total_qty"),
                func.sum(OrderItem.line_total).label("total_revenue"),
            )
            .join(OrderItem, OrderItem.product_id == Product.id)
            .filter(OrderItem.order_id.in_(order_ids))
            .group_by(Product.id, Product.name)
            .order_by(desc("total_qty"))
            .limit(5)
            .all()
        )
        top_products = [
            {
                "product_id": str(r.product_id),
                "name": r.name,
                "total_qty": float(r.total_qty),
                "total_revenue": float(r.total_revenue),
            }
            for r in rows
        ]

    return {
        "period": period,
        "revenue": float(revenue),
        "profit": float(profit),
        "sales_count": sales_count,
        "top_products": top_products,
    }