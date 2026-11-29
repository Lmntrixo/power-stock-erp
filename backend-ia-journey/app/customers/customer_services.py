from uuid import UUID
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.customers.customer_repository import CustomerRepository
from app.customers.models import Customer
from app.customers.schema import CustomerCreate, CustomerUpdate


class CustomerService:
    def __init__(self, db: Session):
        self.db = db
        self.repo = CustomerRepository(db)

    def create(self, data: CustomerCreate, entreprise_id: UUID) -> Customer:
        return self.repo.create(data, entreprise_id)

    def list_all(
        self,
        entreprise_id: UUID,
        q: str | None = None,
        skip: int = 0,
        limit: int = 100,
    ) -> list[Customer]:
        return self.repo.list_all(entreprise_id, q=q, skip=skip, limit=limit)

    def get_by_id(self, customer_id: UUID, entreprise_id: UUID) -> Customer:
        customer = self.repo.get_by_id(customer_id, entreprise_id)
        if customer is None:
            raise HTTPException(404, "Client introuvable")
        return customer

    def update(self, customer_id: UUID, entreprise_id: UUID, data: CustomerUpdate) -> Customer:
        customer = self.repo.update(customer_id, entreprise_id, data)
        if customer is None:
            raise HTTPException(404, "Client introuvable")
        return customer

    def delete(self, customer_id: UUID, entreprise_id: UUID) -> None:
        if not self.repo.delete(customer_id, entreprise_id):
            raise HTTPException(404, "Client introuvable")