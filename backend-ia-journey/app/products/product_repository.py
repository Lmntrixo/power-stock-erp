from uuid import UUID
from datetime import datetime, timezone
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.products.models import Product


class ProductRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, product_id: UUID, entreprise_id: UUID) -> Product | None:
        return (
            self.db.query(Product)
            .filter(Product.id == product_id)
            .filter(Product.entreprise_id == entreprise_id)
            .filter(Product.deleted_at.is_(None))
            .first()
        )

    def get_by_sku(self, sku: str, entreprise_id: UUID, exclude_id: UUID | None = None) -> Product | None:
        q = (
            self.db.query(Product)
            .filter(Product.entreprise_id == entreprise_id)
            .filter(Product.sku == sku)
            .filter(Product.deleted_at.is_(None))
        )
        if exclude_id is not None:
            q = q.filter(Product.id != exclude_id)
        return q.first()

    def list_all(
        self,
        entreprise_id: UUID,
        q: str | None = None,
        skip: int = 0,
        limit: int = 100,
    ) -> tuple[list[Product], int]:
        query = (
            self.db.query(Product)
            .filter(Product.entreprise_id == entreprise_id)
            .filter(Product.deleted_at.is_(None))
        )
        if q:
            pattern = f"%{q}%"
            query = query.filter(or_(Product.name.ilike(pattern), Product.sku.ilike(pattern)))
        total = query.count()
        items = query.order_by(Product.name.asc()).offset(skip).limit(limit).all()
        return items, total

    def create(self, data, entreprise_id: UUID) -> Product:
        product = Product(
            name=data.name,
            sku=data.sku,
            unit=data.unit,
            sale_price=data.sale_price,
            purchase_price=data.purchase_price,
            alert_threshold=data.alert_threshold,
            category_id=data.category_id,
            barcode=data.barcode,
            description=data.description,
            image_url=data.image_url,
            is_active=data.is_active,
            attributes=data.attributes or {},
            entreprise_id=entreprise_id,
        )
        self.db.add(product)
        self.db.commit()
        self.db.refresh(product)
        return product

    def update(self, product_id: UUID, entreprise_id: UUID, data) -> Product | None:
        product = self.get_by_id(product_id, entreprise_id)
        if product is None:
            return None
        for key, value in data.model_dump(exclude_unset=True).items():
            setattr(product, key, value)
        self.db.commit()
        self.db.refresh(product)
        return product

    def delete(self, product_id: UUID, entreprise_id: UUID) -> bool:
        product = self.get_by_id(product_id, entreprise_id)
        if product is None:
            return False
        product.deleted_at = datetime.now(timezone.utc)
        self.db.commit()
        return True