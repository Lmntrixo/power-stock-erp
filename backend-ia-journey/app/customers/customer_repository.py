from uuid import UUID
from datetime import datetime, timezone
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.customers.models import Customer


class CustomerRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, customer_id: UUID, entreprise_id: UUID) -> Customer | None:
        return (
            self.db.query(Customer)
            .filter(Customer.id == customer_id)
            .filter(Customer.entreprise_id == entreprise_id)
            .filter(Customer.deleted_at.is_(None))
            .first()
        )

    def list_all(
        self,
        entreprise_id: UUID,
        q: str | None = None,
        skip: int = 0,
        limit: int = 100,
    ) -> list[Customer]:
        query = (
            self.db.query(Customer)
            .filter(Customer.entreprise_id == entreprise_id)
            .filter(Customer.deleted_at.is_(None))
        )
        if q:
            pattern = f"%{q}%"
            query = query.filter(or_(Customer.name.ilike(pattern), Customer.phone.ilike(pattern)))
        return query.order_by(Customer.name.asc()).offset(skip).limit(limit).all()

    def create(self, data, entreprise_id: UUID) -> Customer:
        customer = Customer(
            name=data.name,
            phone=data.phone,
            email=data.email,
            address=data.address,
            credit_limit=data.credit_limit,
            is_active=data.is_active,
            entreprise_id=entreprise_id,
        )
        self.db.add(customer)
        self.db.commit()
        self.db.refresh(customer)
        return customer

    def update(self, customer_id: UUID, entreprise_id: UUID, data) -> Customer | None:
        customer = self.get_by_id(customer_id, entreprise_id)
        if customer is None:
            return None
        for key, value in data.model_dump(exclude_unset=True).items():
            setattr(customer, key, value)
        self.db.commit()
        self.db.refresh(customer)
        return customer

    def delete(self, customer_id: UUID, entreprise_id: UUID) -> bool:
        customer = self.get_by_id(customer_id, entreprise_id)
        if customer is None:
            return False
        customer.deleted_at = datetime.now(timezone.utc)
        self.db.commit()
        return True