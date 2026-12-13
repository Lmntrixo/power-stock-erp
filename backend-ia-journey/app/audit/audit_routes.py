from datetime import datetime, timedelta, timezone
from decimal import Decimal
from uuid import UUID
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database.dependancies import get_db, get_current_entreprise, require_roles
from app.users.model import APPUser
from app.users.schema import RoleEnum
from app.sales.models import SalesOrder, Payment
from app.cash.models import CashSession
from app.stock_movements.models import StockMovement

router = APIRouter(prefix="/audit", tags=["audit"])


def _get_period_start(period: str) -> datetime | None:
    """Calcule la date de début selon la période demandée."""
    now = datetime.now(timezone.utc)
    if period == "today":
        return now.replace(hour=0, minute=0, second=0, microsecond=0)
    if period == "week":
        return now - timedelta(days=7)
    if period == "month":
        return now - timedelta(days=30)
    return None  # "all" -> aucun filtre de date


def _users_map(db: Session, entreprise_id: UUID) -> dict[UUID, dict]:
    """Charge les utilisateurs de l'entreprise en un seul appel pour éviter les requêtes N+1."""
    users = db.query(APPUser).filter(APPUser.entreprise_id == entreprise_id).all()
    return {
        u.id: {"name": u.name, "role": u.role.value if hasattr(u.role, "value") else str(u.role)}
        for u in users
    }


# =========================================================================
# 1. AUDIT VENDEURS (ventes, CA, remises, annulations par utilisateur)
# =========================================================================
@router.get("/sellers")
def audit_sellers(
    period: str = Query("month", pattern="^(today|week|month|all)$"),
    shop_id: UUID | None = Query(None),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    start = _get_period_start(period)
    users = _users_map(db, entreprise_id)

    query = db.query(SalesOrder).filter(
        SalesOrder.entreprise_id == entreprise_id,
        SalesOrder.deleted_at.is_(None),
        SalesOrder.status != "draft",
    )
    if shop_id:
        query = query.filter(SalesOrder.shop_id == shop_id)
    if start:
        query = query.filter(SalesOrder.created_at >= start)

    orders = query.all()
    stats: dict[str, dict] = {}

    for o in orders:
        key = str(o.sold_by) if o.sold_by else "unknown"
        if key not in stats:
            u_info = users.get(o.sold_by, {"name": "Inconnu", "role": "—"})
            stats[key] = {
                "user_id": key,
                "name": u_info["name"],
                "role": u_info["role"],
                "sales_count": 0,
                "revenue": Decimal("0"),
                "discounts": Decimal("0"),
                "cancelled_count": 0,
                "cancelled_amount": Decimal("0"),
            }

        row = stats[key]
        if o.status == "cancelled":
            row["cancelled_count"] += 1
            row["cancelled_amount"] += Decimal(str(o.total_amount or 0))
        else:
            row["sales_count"] += 1
            row["revenue"] += Decimal(str(o.total_amount or 0))
            row["discounts"] += Decimal(str(o.discount_amount or 0))

    result = []
    for row in stats.values():
        avg_ticket = (row["revenue"] / row["sales_count"]) if row["sales_count"] > 0 else Decimal("0")
        result.append(
            {
                "user_id": row["user_id"],
                "name": row["name"],
                "role": row["role"],
                "sales_count": row["sales_count"],
                "revenue": float(row["revenue"]),
                "avg_ticket": float(round(avg_ticket, 0)),
                "discounts": float(row["discounts"]),
                "cancelled_count": row["cancelled_count"],
                "cancelled_amount": float(row["cancelled_amount"]),
            }
        )

    # Trie par chiffre d'affaires décroissant
    result.sort(key=lambda x: x["revenue"], reverse=True)
    return result


# =========================================================================
# 2. AUDIT CAISSES & ÉCARTS (historique des ouvertures et clôtures)
# =========================================================================
@router.get("/cash-sessions")
def audit_cash_sessions(
    period: str = Query("month", pattern="^(today|week|month|all)$"),
    shop_id: UUID | None = Query(None),
    limit: int = Query(100, ge=1, le=300),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    start = _get_period_start(period)
    users = _users_map(db, entreprise_id)

    query = db.query(CashSession).filter(CashSession.entreprise_id == entreprise_id)
    if shop_id:
        query = query.filter(CashSession.shop_id == shop_id)
    if start:
        query = query.filter(CashSession.opened_at >= start)

    sessions = query.order_by(CashSession.opened_at.desc()).limit(limit).all()

    return [
        {
            "id": str(s.id),
            "shop_id": str(s.shop_id),
            "user_name": users.get(s.user_id, {}).get("name", "Inconnu"),
            "status": s.status.value if hasattr(s.status, "value") else str(s.status),
            "opened_at": s.opened_at.isoformat() if s.opened_at else None,
            "closed_at": s.closed_at.isoformat() if s.closed_at else None,
            "initial_amount": float(s.initial_amount or 0),
            "expected_amount": float(s.expected_amount or 0),
            "counted_amount": float(s.counted_amount) if s.counted_amount is not None else None,
            "variance": float(s.variance) if s.variance is not None else None,
            "notes": s.notes,
        }
        for s in sessions
    ]


# =========================================================================
# 3. AUDIT PAIEMENTS (MTN MoMo, Orange Money, Virement, Espèces + Références)
# =========================================================================
@router.get("/payments")
def audit_payments(
    period: str = Query("month", pattern="^(today|week|month|all)$"),
    shop_id: UUID | None = Query(None),
    method: str | None = Query(None),
    limit: int = Query(200, ge=1, le=500),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    start = _get_period_start(period)
    users = _users_map(db, entreprise_id)

    query = db.query(Payment).filter(
        Payment.entreprise_id == entreprise_id,
        Payment.status == "confirmed",
    )
    if shop_id:
        query = query.filter(Payment.shop_id == shop_id)
    if method:
        query = query.filter(Payment.method == method)
    if start:
        query = query.filter(Payment.paid_at >= start)

    payments = query.order_by(Payment.paid_at.desc()).limit(limit).all()

    # Récupère les numéros de commande associés en une seule requête
    order_ids = list({p.order_id for p in payments if p.order_id})
    orders_map: dict[UUID, str] = {}
    if order_ids:
        orders = db.query(SalesOrder.id, SalesOrder.order_number).filter(SalesOrder.id.in_(order_ids)).all()
        orders_map = {o.id: o.order_number for o in orders}

    # Calcule les totaux par mode de paiement sur la sélection
    totals = {"cash": 0.0, "mtn_momo": 0.0, "orange_money": 0.0, "bank": 0.0, "other": 0.0}
    items = []
    for p in payments:
        amt = float(p.amount or 0)
        if p.method in totals:
            totals[p.method] += amt
        else:
            totals["other"] += amt

        items.append(
            {
                "id": str(p.id),
                "shop_id": str(p.shop_id),
                "order_id": str(p.order_id) if p.order_id else None,
                "order_number": orders_map.get(p.order_id, "—"),
                "method": p.method,
                "amount": amt,
                "provider_ref": p.provider_ref,
                "paid_at": p.paid_at.isoformat() if p.paid_at else None,
                "received_by_name": users.get(p.received_by, {}).get("name", "Inconnu"),
            }
        )

    return {"totals": totals, "items": items}


# =========================================================================
# 4. AUDIT ACTIONS SENSIBLES (annulations, retours, ajustements de stock)
# =========================================================================
@router.get("/sensitive-actions")
def audit_sensitive_actions(
    period: str = Query("month", pattern="^(today|week|month|all)$"),
    shop_id: UUID | None = Query(None),
    limit: int = Query(150, ge=1, le=300),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db),
):
    start = _get_period_start(period)
    users = _users_map(db, entreprise_id)

    query = db.query(StockMovement).filter(
        StockMovement.entreprise_id == entreprise_id,
        StockMovement.movement_type.in_(["customer_return", "adjustment"]),
    )
    if shop_id:
        query = query.filter(StockMovement.shop_id == shop_id)
    if start:
        query = query.filter(StockMovement.created_at >= start)

    movements = query.order_by(StockMovement.created_at.desc()).limit(limit).all()

    return [
        {
            "id": str(m.id),
            "shop_id": str(m.shop_id),
            "product_id": str(m.product_id),
            "movement_type": m.movement_type.value if hasattr(m.movement_type, "value") else str(m.movement_type),
            "reference_type": m.reference_type,
            "reference_id": str(m.reference_id) if m.reference_id else None,
            "quantity": float(m.quantity or 0),
            "reason": m.reason,
            "user_name": users.get(m.created_by, {}).get("name", "Système"),
            "created_at": m.created_at.isoformat() if m.created_at else None,
        }
        for m in movements
    ]