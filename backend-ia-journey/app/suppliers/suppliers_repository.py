from uuid import UUID
from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.suppliers.models import Supplier


class SupplierRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, supplier_id: UUID, entreprise_id: UUID) -> Supplier | None:
        return (
            self.db.query(Supplier)
            .filter(Supplier.id == supplier_id)
            .filter(Supplier.entreprise_id == entreprise_id)
            .filter(Supplier.deleted_at.is_(None))
            .first()
        )

    def list_all(self, entreprise_id: UUID) -> list[Supplier]:
        return (
            self.db.query(Supplier)
            .filter(Supplier.entreprise_id == entreprise_id)
            .filter(Supplier.deleted_at.is_(None))
            .order_by(Supplier.name.asc())
            .all()
        )

    def create(self, data, entreprise_id: UUID) -> Supplier:
        supplier = Supplier(
            name=data.name,
            phone=data.phone,
            email=data.email,
            address=data.address,
            notes=data.notes,
            is_active=data.is_active,
            entreprise_id=entreprise_id,
        )
        self.db.add(supplier)
        self.db.commit()
        self.db.refresh(supplier)
        return supplier

    def update(self, supplier_id: UUID, entreprise_id: UUID, data) -> Supplier | None:
        supplier = self.get_by_id(supplier_id, entreprise_id)
        if supplier is None:
            return None
        for key, value in data.model_dump(exclude_unset=True).items():
            setattr(supplier, key, value)
        self.db.commit()
        self.db.refresh(supplier)
        return supplier

    def delete(self, supplier_id: UUID, entreprise_id: UUID) -> bool:
        supplier = self.get_by_id(supplier_id, entreprise_id)
        if supplier is None:
            return False
        supplier.deleted_at = datetime.now(timezone.utc)
        self.db.commit()
        return True