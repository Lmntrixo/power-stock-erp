from uuid import UUID
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database.dependancies import get_db,get_current_entreprise, require_roles
#from app.core.auth.dependancies import get_current_entreprise, require_roles
from app.users.model import APPUser
from app.users.schema import RoleEnum
from app.cash.cash_service import CashService
from app.cash.schemas import CashSessionOpen, CashSessionClose, CashSessionRead, CashSessionStats

router = APIRouter(prefix="/cash-sessions", tags=["cash-sessions"])

@router.get("/current", response_model=CashSessionStats | None)
def get_current_session(
    shop_id: UUID,
    entreprise_id: UUID = Depends(get_current_entreprise),
    db: Session = Depends(get_db),
):
    service = CashService(db)
    session = service.get_current_session(shop_id, entreprise_id)
    if not session:
        return None
    return service.get_session_stats(session.id, entreprise_id)

@router.post("/open", response_model=CashSessionRead)
def open_session(
    data: CashSessionOpen,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager, RoleEnum.cashier)),
    db: Session = Depends(get_db),
):
    return CashService(db).open_session(data, entreprise_id, current_user.id)

@router.post("/{session_id}/close", response_model=CashSessionRead)
def close_session(
    session_id: UUID,
    data: CashSessionClose,
    entreprise_id: UUID = Depends(get_current_entreprise),
    current_user: APPUser = Depends(require_roles(RoleEnum.owner, RoleEnum.manager, RoleEnum.cashier)),
    db: Session = Depends(get_db),
):
    return CashService(db).close_session(session_id, data, entreprise_id)