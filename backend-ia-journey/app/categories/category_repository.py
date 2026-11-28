from app.categories.models import Category
from app.categories.shema import CategoryCreate, CategoryUpdate
from sqlalchemy.orm import Session
from uuid import UUID as uuid

class CategoryRepository:
    def __init__(self, db: Session):
        self.db=db
    
    def get_by_id(self,category_id:uuid, entreprise_id:uuid)->Category | None:
        return(
            self.db.query(Category)
            .filter(Category.id == category_id)
            .filter(Category.entreprise_id == entreprise_id)
            .filter(Category.deleted_at.is_(None))
            .first()
        )

    def get_by_name(self, name:str, entreprise_id:uuid, exclude_id:uuid | None = None)->Category| None:
        query = (
            self.db.query(Category)
            .filter(Category.entreprise_id == entreprise_id)
            .filter(Category.name == name)
            .filter(Category.deleted_at.is_(None))
        )
        if exclude_id is not None:
            query = query.filter(Category.id != exclude_id)
        return query.first()

    def list_all(self, entreprise_id:uuid)->list[Category]:
        return(
            self.db.query(Category)
            .filter(Category.entreprise_id == entreprise_id)
            .filter(Category.deleted_at.is_(None))
            .order_by(Category.name.asc())
            .all()
        )
    def has_children(self,category_id:uuid, entreprise_id:uuid)->bool:
        return(
            self.db.query(Category)
            .filter(Category.parent_id == category_id)
            .filter(Category.entreprise_id == entreprise_id)
            .filter(Category.deleted_at.is_(None))
            .first()
        ) is not None

    def create(self,data:CategoryCreate,entreprise_id:uuid)-> Category:
            category = Category(
                name= data.name,
                parent_id=data.parent_id,
                entreprise_id = entreprise_id
            )
            self.db.add(category)
            self.db.commit()
            self.db.refresh(category)
            return category

    def update(self,category_id: uuid, entreprise_id:uuid, data:CategoryUpdate)->Category | None:
        category = self.get_by_id(category_id, entreprise_id)
        if category is None:
            return None
        for key, value in data.model_dump(exclude_unset=True).items():
            setattr(category, key, value)
        self.db.commit()
        self.db.refresh(category)
        return category
    def delete(self,category_id:uuid,entreprise_id:uuid)->bool:
        category = self.get_by_id(category_id,entreprise_id)
        if category is None:
            return None
        from datetime import datetime,timezone
        category.deleted_at = datetime.now(timezone.utc)
        return True