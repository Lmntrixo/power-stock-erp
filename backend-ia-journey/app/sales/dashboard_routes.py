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
from app.expenses.models import Expense  # ✅ Ajout de l'import

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/stats")
def get_dashboard_stats(
    period: str = Query("today", pattern="^(today|week|month)$"),
    shop_id: UUID | None = Query(None),  # ✅ Ajout du filtre boutique
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    """Retourne les stats agregees : CA, dépenses, bénéfice net, top produits."""
    now = datetime.now(timezone.utc)
    if period == "today":
        start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    elif period == "week":
        start = now - timedelta(days=7)
    else:
        start = now - timedelta(days=30)

    # 1. Ventes
    sales_query = (
        db.query(SalesOrder)
        .filter(SalesOrder.entreprise_id == entreprise_id)
        .filter(SalesOrder.status.in_(["paid", "partially_paid", "confirmed"]))
        .filter(SalesOrder.confirmed_at >= start)
        .filter(SalesOrder.deleted_at.is_(None))
    )
    if shop_id:
        sales_query = sales_query.filter(SalesOrder.shop_id == shop_id)

    sales = sales_query.all()
    sales_count = len(sales)
    revenue = sum((Decimal(str(s.total_amount)) for s in sales), Decimal("0"))

    # 2. Coût d'achat (COGS)
    order_ids = [s.id for s in sales]
    cost = Decimal("0")
    if order_ids:
        cost_row = (
            db.query(func.sum(OrderItem.unit_cost * OrderItem.quantity))
            .filter(OrderItem.order_id.in_(order_ids))
            .scalar()
        )
        cost = Decimal(str(cost_row or 0))

    gross_profit = revenue - cost

    # 3. Dépenses
    expenses_query = (
        db.query(func.sum(Expense.amount))
        .filter(Expense.entreprise_id == entreprise_id)
        .filter(Expense.spent_at >= start)
        .filter(Expense.deleted_at.is_(None))
    )
    if shop_id:
        expenses_query = expenses_query.filter(Expense.shop_id == shop_id)
    
    total_expenses = Decimal(str(expenses_query.scalar() or 0))

    # 4. Bénéfice Net réel
    net_profit = gross_profit - total_expenses

    # 5. Top 5 produits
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
        "expenses": float(total_expenses),
        "net_profit": float(net_profit),
        "sales_count": sales_count,
        "top_products": top_products,
    }