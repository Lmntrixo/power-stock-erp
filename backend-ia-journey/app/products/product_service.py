from uuid import UUID
import uuid
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.categories.category_repository import CategoryRepository
from app.products.models import Product
from app.products.product_repository import ProductRepository
from app.products.schema import ProductCreate, ProductUpdate


class ProductService:
    def __init__(self, db: Session):
        self.db = db
        self.repo = ProductRepository(db)
        self.category_repo = CategoryRepository(db)

    def create(self, data: ProductCreate, entreprise_id: UUID) -> Product:
        if self.repo.get_by_sku(data.sku, entreprise_id):
            raise HTTPException(409, "Un produit avec ce SKU existe déjà")
        if data.category_id is not None:
            if self.category_repo.get_by_id(data.category_id, entreprise_id) is None:
                raise HTTPException(404, "Catégorie introuvable")
        if not data.sku or not data.sku.strip():
        # Génère un SKU basé sur le nom (3 lettres) + 4 chiffres aléatoires
            prefix = data.name[:3].upper().replace(" ", "")
            data.sku = f"{prefix}-{uuid.uuid4().hex[:4].upper()}"
        return self.repo.create(data, entreprise_id)

    def list_all(self, entreprise_id: UUID, q: str | None = None, skip: int = 0, limit: int = 100):
        return self.repo.list_all(entreprise_id, q=q, skip=skip, limit=limit)

    def get_by_id(self, product_id: UUID, entreprise_id: UUID) -> Product:
        p = self.repo.get_by_id(product_id, entreprise_id)
        if p is None:
            raise HTTPException(404, "Produit introuvable")
        return p

    def update(self, product_id: UUID, entreprise_id: UUID, data: ProductUpdate) -> Product:
        product = self.repo.get_by_id(product_id, entreprise_id)
        if product is None:
            raise HTTPException(404, "Produit introuvable")
        if data.sku is not None and data.sku != product.sku:
            if self.repo.get_by_sku(data.sku, entreprise_id, exclude_id=product_id):
                raise HTTPException(409, "Un produit avec ce SKU existe déjà")
        if data.category_id is not None:
            if self.category_repo.get_by_id(data.category_id, entreprise_id) is None:
                raise HTTPException(404, "Catégorie introuvable")
        return self.repo.update(product_id, entreprise_id, data)

    def delete(self, product_id: UUID, entreprise_id: UUID) -> None:
        if not self.repo.delete(product_id, entreprise_id):
            raise HTTPException(404, "Produit introuvable")