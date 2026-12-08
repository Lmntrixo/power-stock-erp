from app.entreprise.models import Entreprise
from app.entreprise.schemas import EntrepriseResponse
from app.entreprise.schemas import EntrepriseCreate,EntrepriseUpdate,EntrepriseResponse
from app.entreprise.entreprise_repository import EntrepriseRepository
from sqlalchemy.orm import Session
from app.entreprise.entreprise_service import EntrepriseService
from fastapi import HTTPException,status    
from fastapi import APIRouter,Depends, UploadFile, File
import os, uuid
from pathlib import Path
UPLOAD_DIR = Path("app/static/logos")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

from app.core.database.dependancies import get_db,require_roles,get_current_entreprise
from uuid import UUID as uuid
from app.users.schema import RoleEnum
from app.users.model import APPUser

router = APIRouter(prefix="/entreprises",tags=["entreprises"])

@router.get("/me", response_model=EntrepriseResponse, status_code=200)
def get_my_enterprise(
    entreprise_id: uuid = Depends(get_current_entreprise),
    db: Session = Depends(get_db),
):
    """Récupère les informations de l'entreprise connectée."""
    from app.entreprise.models import Entreprise
    
    # On requête directement pour être sûr que ça marche
    entreprise = db.query(Entreprise).filter(Entreprise.id == entreprise_id).first()
    
    if entreprise is None:
        print(f"⚠️ ERREUR: L'entreprise {entreprise_id} n'existe pas en base.")
        raise HTTPException(status_code=404, detail="Entreprise introuvable")
        
    return entreprise

@router.post("",response_model=EntrepriseResponse,status_code=201)
def entreprise_create(data:EntrepriseCreate,db:Session=Depends(get_db)):
    
    try:
        entreprise = EntrepriseService(db).create_entreprise(data)
        return entreprise
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT,detail=str(exc)) from exc

@router.get("",response_model=list[EntrepriseResponse],status_code=200)
def list_of_entreprise(db:Session=Depends(get_db)):
    
    try:
        liste = EntrepriseService(db).list_all_entreprise()
        return liste
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,detail=str(exc)) from exc

@router.patch("/me",response_model=EntrepriseUpdate,status_code=201)
def update_entreprise_route(data:EntrepriseUpdate,db:Session=Depends(get_db),curent_user:APPUser = Depends(require_roles(RoleEnum.owner)), entreprise_id:uuid=Depends(get_current_entreprise)):
    try:
        return EntrepriseService(db).updating_entreprise(data,entreprise_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,detail=str(exc)) from exc

@router.delete("",response_model=EntrepriseResponse,status_code=200)
def deleting_entreprise(db:Session=Depends(get_db),entreprise_id:uuid=Depends(get_current_entreprise)):
    try:
        return EntrepriseService(db).delete_an_enreprise(entreprise_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,detail=str(exc)) from exc

@router.post("/me/logo", response_model=EntrepriseResponse)
async def upload_logo(
    file: UploadFile = File(...),
    entreprise_id: uuid= Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner)),
    db: Session = Depends(get_db),
):
    """Upload du logo de l'entreprise."""
    # Validation
    if not file.content_type.startswith("image/"):
        raise HTTPException(400, "Le fichier doit être une image (PNG, JPG...)")
    
    ext = file.filename.split(".")[-1].lower()
    if ext not in ["png", "jpg", "jpeg", "svg", "webp"]:
        raise HTTPException(400, "Format d'image non supporté")
    
    # Sauvegarde
    filename = f"{entreprise_id}.{ext}"
    filepath = UPLOAD_DIR / filename
    content = await file.read()
    
    if len(content) > 2 * 1024 * 1024:  # 2 MB max
        raise HTTPException(400, "Le logo ne doit pas dépasser 2 Mo")
    
    with open(filepath, "wb") as f:
        f.write(content)
    
    # Met à jour l'entreprise
    entreprise = db.query(Entreprise).filter(Entreprise.id == entreprise_id).first()
    entreprise.logo_url = f"/static/logos/{filename}"
    db.commit()
    db.refresh(entreprise)
    return entreprise

from fastapi import UploadFile, File
from pathlib import Path

UPLOAD_DIR = Path("app/static/logos")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


@router.post("/me/logo", response_model=EntrepriseResponse)
async def upload_logo(
    file: UploadFile = File(...),
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner)),
    db: Session = Depends(get_db),
):
    """Upload du logo de l'entreprise."""
    # Validation type MIME
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(400, "Le fichier doit être une image (PNG, JPG, SVG, WebP)")

    ext = file.filename.split(".")[-1].lower()
    if ext not in ["png", "jpg", "jpeg", "svg", "webp"]:
        raise HTTPException(400, "Format non supporté. Utilisez PNG, JPG, SVG ou WebP")

    # Lecture + validation taille
    content = await file.read()
    if len(content) > 2 * 1024 * 1024:  # 2 MB
        raise HTTPException(400, "Le logo ne doit pas dépasser 2 Mo")

    # Sauvegarde (on remplace l'ancien logo du même nom)
    filename = f"{entreprise_id}.{ext}"
    filepath = UPLOAD_DIR / filename
    with open(filepath, "wb") as f:
        f.write(content)

    # Mise à jour entreprise
    entreprise = db.query(Entreprise).filter(Entreprise.id == entreprise_id).first()
    if entreprise is None:
        raise HTTPException(404, "Entreprise introuvable")

    entreprise.logo_url = f"/static/logos/{filename}"
    db.commit()
    db.refresh(entreprise)
    return entreprise