from uuid import UUID as uuid
from fastapi import HTTPException,status
from sqlalchemy.orm import Session

from app.categories.models import Category
from app.categories.shema import CategoryCreate,CategoryUpdate
from app.categories.category_repository import CategoryRepository

class CategoryService:
    MAX_DEPTH = 20 # garde-fou contre les cycle infinis

    def __init__(self,db:Session):
        self.db=db
        self.category_repo=CategoryRepository(db)

    def create(self,data:CategoryCreate, entreprise_id:uuid)->Category:
        #1.unicite du nom par entreprise
        if self.category_repo.get_by_name(data.name, entreprise_id):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Une categorie avec ce nom existe deja"
            )
        #2. si parent_id fourni: doit exister dans la meme entreprise
        if data.parent_id is not None:
            parent = self.category_repo.get_by_id(data.parent_id, entreprise_id)
            if parent is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Categories parente introuvable",
                )
        return self.category_repo.create(data,entreprise_id)

    def list_all(self,entreprise_id:uuid)->list[Category]:
        return self.category_repo.list_all(entreprise_id)

    def get_by_id(self,category_id:uuid,entreprise_id:uuid)->Category:
        category =self.category_repo.get_by_id(category_id,entreprise_id)
        if category is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Categorie introuvable"
            )      
        return category

    def update(self,category_id:uuid,entreprise_id:uuid, data:Category)->Category:
        #1verifie que la categorie existe
        category = self.category_repo.get_by_id(category_id,entreprise_id)
        if category is None:
            raise HTTPException(
                satus_code=status.HTTP_404_NOT_FOUND,
                detail="Categorie introuvable"
            )
        
        #2. unicite du nom(si change)
        if data.name is not None and data.name != category.name:
            if self.category_repo.get_by_name(data.name, entreprise_id,exclude_id=category_id):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Une categorie avec ce nom existe deja",
                )

        #3. si parent_id fourni: existe dans la meme entreprise
        if data.parent_id is not None:
            if data.parent_id == category_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Une categorie ne peut pas eter son propre parent",
                )
            parent = self.category_repo.get_by_id(data.parent_id, entreprise_id)
            if parent is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Categorie parente introuvable",)
                        
            
            #4. pas de cycle: on remonte la chaine des parents
            self._check_no_cycle(data.parent_id, category_id, entreprise_id)

        return self.category_repo.update(category_id, entreprise_id,data)
    
    def _check_no_cycle(self, parent_id:uuid,category_id:uuid, entreprise_id:uuid)->None:
        """Remonte la chaine depuis parent_id: si on retrouve category_id, c'est une cycle"""
        current_id = parent_id
        for _ in range(self.MAX_DEPTH):
            if current_id == category_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Cycle detecte dans la hierachie des categories"
                )
            current = self.category_repo.get_by_id(current_id, entreprise_id)
            if current is None or current.parent_id is None:
                return 
            current_id = current.parent_id
        # si on depasse MAX_DEPTH sans finir, on refuse par securite
        raise  HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hierachie trop profonde ou cycle suspect",
        )


    def delete(self,category_id:uuid, entreprise_id:uuid)->None:
        category = self.category_repo.get_by_id(category_id,entreprise_id)
        if category is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Categorie introuvable"
            )
        if self.category_repo.has_children(category_id, entreprise_id):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cette categorie a des sous categories. Suprimez-les d'abord"
            )
        self.category_repo.delete(category_id,entreprise_id)