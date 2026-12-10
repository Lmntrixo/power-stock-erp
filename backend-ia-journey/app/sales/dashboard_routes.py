from uuid import UUID
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from app.core.database.dependancies import get_db, get_current_entreprise, require_roles
from app.users.model import APPUser
from app.users.schema import RoleEnum
from app.sales.models import SalesOrder, OrderItem
from app.expenses.models import Expense
from app.stock_movements.models import StockMovement

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

@router.get("/stats")
def get_dashboard_stats(
    period: str = Query("today", pattern="^(today|week|month)$"),
    shop_id: UUID | None = Query(None),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    if period == "today":
        start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    elif period == "week":
        start = now - timedelta(days=7)
    else:
        start = now - timedelta(days=30)

    # 1. Chargement optimisé des ventes + items + produits (évite le N+1)
    sales_query = (
        db.query(SalesOrder)
        .options(
            selectinload(SalesOrder.items).joinedload(OrderItem.product)
        )
        .filter(
            SalesOrder.entreprise_id == entreprise_id,
            SalesOrder.status.in_(["paid", "partially_paid", "confirmed"]),
            SalesOrder.confirmed_at >= start,
            SalesOrder.deleted_at.is_(None),
        )
    )
    if shop_id:
        sales_query = sales_query.filter(SalesOrder.shop_id == shop_id)

    sales = sales_query.all()
    sales_count = len(sales)
    order_ids = [s.id for s in sales]

    # 2. Récupération des retours en une seule requête
    returns_map: dict[tuple[UUID, UUID], Decimal] = {}
    if order_ids:
        returns_query = (
            db.query(
                StockMovement.reference_id,
                StockMovement.product_id,
                func.sum(func.abs(StockMovement.quantity)).label("qty"), # abs() sécurise le signe
            )
            .filter(
                StockMovement.entreprise_id == entreprise_id, # Toujours isoler le tenant
                StockMovement.reference_id.in_(order_ids),
                StockMovement.movement_type == "customer_return",
            )
            .group_by(StockMovement.reference_id, StockMovement.product_id)
            .all()
        )
        returns_map = {
            (r.reference_id, r.product_id): Decimal(str(r.qty or 0))
            for r in returns_query
        }

    # 3. Calcul cohérent du CA Net, COGS et Top Produits en Decimal
    net_revenue = Decimal("0")
    total_cost = Decimal("0")
    top_products_map = {}

    for order in sales:
        # Si tu as des remises globales sur la commande (order.discount_amount), déduis-les ici
        order_discount = Decimal(str(getattr(order, "discount_amount", 0) or 0))
        net_revenue -= order_discount

        for item in order.items:
            qty = Decimal(str(item.quantity))
            returned_qty = returns_map.get((order.id, item.product_id), Decimal("0"))
            net_qty = max(Decimal("0"), qty - returned_qty)

            if net_qty > 0:
                unit_price = Decimal(str(item.unit_price))
                unit_cost = Decimal(str(item.unit_cost))

                item_revenue = unit_price * net_qty
                item_cost = unit_cost * net_qty

                net_revenue += item_revenue
                total_cost += item_cost

                if item.product_id not in top_products_map:
                    top_products_map[item.product_id] = {
                        "product_id": str(item.product_id),
                        "name": item.product.name if item.product else "Produit inconnu",
                        "total_qty": Decimal("0"),
                        "total_revenue": Decimal("0"),
                    }

                top_products_map[item.product_id]["total_qty"] += net_qty
                top_products_map[item.product_id]["total_revenue"] += item_revenue

    gross_profit = net_revenue - total_cost

    # 4. Dépenses
    expenses_query = (
        db.query(func.sum(Expense.amount))
        .filter(
            Expense.entreprise_id == entreprise_id,
            Expense.spent_at >= start,
            Expense.deleted_at.is_(None),
        )
    )
    if shop_id:
        expenses_query = expenses_query.filter(Expense.shop_id == shop_id)

    total_expenses = Decimal(str(expenses_query.scalar() or 0))

    # 5. Bénéfice Net réel
    net_profit = gross_profit - total_expenses

    # 6. Tri et formatage du Top 5
    sorted_products = sorted(
        top_products_map.values(),
        key=lambda x: x["total_qty"],
        reverse=True,
    )[:5]

    top_products = [
        {
            "product_id": p["product_id"],
            "name": p["name"],
            "total_qty": float(p["total_qty"]),
            "total_revenue": float(p["total_revenue"]),
        }
        for p in sorted_products
    ]

    return {
        "period": period,
        "revenue": float(net_revenue),
        "gross_profit": float(gross_profit), # Utile pour le tableau de bord
        "expenses": float(total_expenses),
        "net_profit": float(net_profit),
        "sales_count": sales_count,
        "top_products": top_products,
    }
