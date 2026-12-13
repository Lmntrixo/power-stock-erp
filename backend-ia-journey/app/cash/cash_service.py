from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID
from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.cash.models import CashSession, CashSessionStatus
from app.cash.schemas import CashSessionOpen, CashSessionClose
from app.sales.models import Payment
from app.expenses.models import Expense

class CashService:
    def __init__(self, db: Session):
        self.db = db

    def get_current_session(self, shop_id: UUID, entreprise_id: UUID) -> CashSession | None:
        return self.db.query(CashSession).filter(
            CashSession.entreprise_id == entreprise_id,
            CashSession.shop_id == shop_id,
            CashSession.status == CashSessionStatus.open,
        ).first()

    def open_session(self, data: CashSessionOpen, entreprise_id: UUID, user_id: UUID) -> CashSession:
        existing = self.get_current_session(data.shop_id, entreprise_id)
        if existing:
            raise HTTPException(400, "Une session de caisse est déjà ouverte pour cette boutique.")

        session = CashSession(
            entreprise_id=entreprise_id,
            shop_id=data.shop_id,
            user_id=user_id,
            initial_amount=data.initial_amount,
            opened_at=datetime.now(timezone.utc),
            status=CashSessionStatus.open,
            notes=data.notes,
        )
        self.db.add(session)
        self.db.commit()
        self.db.refresh(session)
        return session

    # def get_session_stats(self, session_id: UUID, entreprise_id: UUID):
    #     session = self.db.query(CashSession).filter(
    #         CashSession.id == session_id, CashSession.entreprise_id == entreprise_id
    #     ).first()
    #     if not session:
    #         raise HTTPException(404, "Session introuvable")

    #     # Somme des paiements en espèces confirmés depuis l'ouverture
    #     cash_sales = self.db.query(func.sum(Payment.amount)).filter(
    #         Payment.entreprise_id == entreprise_id,
    #         Payment.method == "cash",
    #         Payment.status == "confirmed",
    #         Payment.paid_at >= session.opened_at,
    #     ).scalar() or Decimal("0")

    #     # Somme des dépenses depuis l'ouverture
    #     cash_expenses = self.db.query(func.sum(Expense.amount)).filter(
    #         Expense.entreprise_id == entreprise_id,
    #         Expense.shop_id == session.shop_id,
    #         Expense.spent_at >= session.opened_at,
    #         Expense.deleted_at.is_(None)
    #     ).scalar() or Decimal("0")

    #     expected = session.initial_amount + cash_sales - cash_expenses

    #     return {
    #         "session": session,
    #         "cash_sales": cash_sales,
    #         "cash_expenses": cash_expenses,
    #         "expected_in_drawer": expected,
    #     }


    def _sum_payments_by_method(self, session: CashSession, entreprise_id: UUID, method: str) -> Decimal:
        """Calcule le total des paiements confirmés pour une boutique et un mode donné depuis l'ouverture."""
        return (
            self.db.query(func.sum(Payment.amount))
            .filter(
                Payment.entreprise_id == entreprise_id,
                Payment.shop_id == session.shop_id,  # Filtre indispensable par boutique
                Payment.method == method,
                Payment.status == "confirmed",
                Payment.paid_at >= session.opened_at,
            )
            .scalar()
            or Decimal("0")
        )

    def get_session_stats(self, session_id: UUID, entreprise_id: UUID):
        session = self.db.query(CashSession).filter(
            CashSession.id == session_id, CashSession.entreprise_id == entreprise_id
        ).first()
        if not session:
            raise HTTPException(404, "Session introuvable")

        cash_sales = self._sum_payments_by_method(session, entreprise_id, "cash")
        mtn_momo_sales = self._sum_payments_by_method(session, entreprise_id, "mtn_momo")
        orange_money_sales = self._sum_payments_by_method(session, entreprise_id, "orange_money")
        bank_sales = self._sum_payments_by_method(session, entreprise_id, "bank")
        other_sales = self._sum_payments_by_method(session, entreprise_id, "other")

        cash_expenses = self.db.query(func.sum(Expense.amount)).filter(
            Expense.entreprise_id == entreprise_id,
            Expense.shop_id == session.shop_id,
            Expense.spent_at >= session.opened_at,
            Expense.deleted_at.is_(None),
        ).scalar() or Decimal("0")

        expected = session.initial_amount + cash_sales - cash_expenses

        return {
            "session": session,
            "cash_sales": cash_sales,
            "cash_expenses": cash_expenses,
            "expected_in_drawer": expected,
            "mtn_momo_sales": mtn_momo_sales,
            "orange_money_sales": orange_money_sales,
            "bank_sales": bank_sales,
            "other_sales": other_sales,
        }

    def close_session(self, session_id: UUID, data: CashSessionClose, entreprise_id: UUID) -> CashSession:
        stats = self.get_session_stats(session_id, entreprise_id)
        session = stats["session"]

        session.expected_amount = stats["expected_in_drawer"]
        session.counted_amount = data.counted_amount
        session.variance = data.counted_amount - session.expected_amount
        session.closed_at = datetime.now(timezone.utc)
        session.status = CashSessionStatus.closed
        if data.notes:
            session.notes = (session.notes or "") + f" | Clôture: {data.notes}"

        self.db.commit()
        self.db.refresh(session)
        return session