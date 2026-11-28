from uuid import UUID as uuid
from fastapi import APIRouter, Depends,HTTPException,status
from sqlalchemy.orm import Session

from app.categories.category_service import CategoryService
from app.categories.shema import CategoryCreate, CategoryResponse, CategoryUpdate
from app.core.database.dependancies import get_current_user,get_current_entreprise,get_db, require_roles

from app.users.model import APPUser
from app.users.schema import RoleEnum

router = APIRouter(prefix="/categories", tags=["categories"])

@router.post("", response_model=CategoryResponse, status_code=201)
def create_category(
    data:CategoryCreate,
    entreprise_id:uuid =Depends(get_current_entreprise),
    current_user:APPUser = Depends(require_roles(RoleEnum.owner,RoleEnum.manager)),
    db:Session = Depends(get_db)
):
    return CategoryService(db).create(data,entreprise_id)


@router.get("", response_model=list[CategoryResponse], status_code=200)
def list_categories(
    entreprise_id:uuid = Depends(get_current_entreprise),
    db:Session = Depends(get_db),
):
    return CategoryService(db).list_all(entreprise_id)

@router.get("/{category_id}", response_model=CategoryResponse, status_code=200)
def get_category(
    category_id:uuid,
    entreprise_id:uuid = Depends(get_current_entreprise),
    db:Session = Depends(get_db)
 ):
    return CategoryService(db).get_by_id(category_id, entreprise_id)

@router.patch("/{category_id}", response_model=CategoryResponse, status_code=200)
def update_category(
    data:CategoryUpdate,
    category_id:uuid,
    entreprise_id:uuid =Depends(get_current_entreprise),
    current_user:APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager)),
    db: Session = Depends(get_db)  ):
    return CategoryService(db).update(category_id,entreprise_id,data)


@router.delete("/{category_id}", status_code=204)
def delete_category(
    category_id:uuid,
    entreprise_id:uuid=Depends(get_current_entreprise),
    current_user:APPUser=Depends(require_roles(RoleEnum.owner)),
    db: Session = Depends(get_db)
):
    CategoryService(db).delete(category_id,entreprise_id)
    return None