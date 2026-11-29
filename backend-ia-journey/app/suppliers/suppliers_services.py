from uuid import UUID
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.suppliers.models import Supplier
from app.suppliers.suppliers_repository import SupplierRepository
from app.suppliers.schema import SupplierCreate, SupplierUpdate


class SupplierService:
    def __init__(self, db: Session):
        self.db = db
        self.repo = SupplierRepository(db)

    def create(self, data: SupplierCreate, entreprise_id: UUID) -> Supplier:
        return self.repo.create(data, entreprise_id)

    def list_all(self, entreprise_id: UUID) -> list[Supplier]:
        return self.repo.list_all(entreprise_id)

    def get_by_id(self, supplier_id: UUID, entreprise_id: UUID) -> Supplier:
        supplier = self.repo.get_by_id(supplier_id, entreprise_id)
        if supplier is None:
            raise HTTPException(404, "Fournisseur introuvable")
        return supplier

    def update(self, supplier_id: UUID, entreprise_id: UUID, data: SupplierUpdate) -> Supplier:
        supplier = self.repo.update(supplier_id, entreprise_id, data)
        if supplier is None:
            raise HTTPException(404, "Fournisseur introuvable")
        return supplier

    def delete(self, supplier_id: UUID, entreprise_id: UUID) -> None:
        if not self.repo.delete(supplier_id, entreprise_id):
            raise HTTPException(404, "Fournisseur introuvable")