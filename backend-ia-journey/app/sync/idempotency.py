from uuid import UUID, uuid4
from typing import Callable, Any
from fastapi import HTTPException, Request
from fastapi.encoders import jsonable_encoder
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.sync.models import IdempotencyKey


def execute_idempotent(
    db: Session,
    entreprise_id: UUID,
    request: Request,
    endpoint: str,
    fn: Callable[[], Any],
    response_model=None,
) -> Any:
    """
    Enveloppe une route POST critique avec idempotence.

    Usage :
        return execute_idempotent(
            db=db,
            entreprise_id=entreprise_id,
            request=request,
            endpoint="POST /sales",
            fn=lambda: SalesService(db).create(data, entreprise_id, current_user.id),
            response_model=SalesOrderRead,
        )

    - Si pas de header `Idempotency-Key` → comportement normal (legacy clients)
    - Si clé déjà connue → renvoie la réponse stockée sans ré-exécuter
    - Si première fois → exécute, stocke, retourne
    - Si crash pendant l'exécution → la clé est supprimée, le client peut retenter
    """
    key = request.headers.get("Idempotency-Key")
    if not key:
        return fn()

    # 1. Tente de "claim" la clé (atomique via contrainte UNIQUE)
    claim_id = uuid4()
    try:
        db.add(IdempotencyKey(
            id=claim_id,
            entreprise_id=entreprise_id,
            key=key,
            endpoint=endpoint,
            response_body={"_processing": True},
        ))
        db.commit()
    except IntegrityError:
        # Quelqu'un a déjà claim cette clé (en cours ou terminé)
        db.rollback()
        existing = (
            db.query(IdempotencyKey)
            .filter(
                IdempotencyKey.entreprise_id == entreprise_id,
                IdempotencyKey.key == key,
                IdempotencyKey.endpoint == endpoint,
            )
            .first()
        )
        if existing and isinstance(existing.response_body, dict) \
           and not existing.response_body.get("_processing"):
            return existing.response_body
        raise HTTPException(
            status_code=409,
            detail="Requête en cours de traitement pour cette clé. Réessayez dans un instant.",
        )

    # 2. Exécute la logique réelle
    try:
        result = fn()
    except Exception:
        # Cleanup : libère la clé pour permettre le retry
        db.rollback()
        db.query(IdempotencyKey).filter(IdempotencyKey.id == claim_id).delete()
        db.commit()
        raise

    # 3. Sérialise et stocke la réponse
    try:
        if response_model is not None:
            encoded = response_model.model_validate(result).model_dump(mode="json")
        else:
            encoded = jsonable_encoder(result)
    except Exception:
        encoded = {"id": str(getattr(result, "id", None))}

    record = db.query(IdempotencyKey).filter(IdempotencyKey.id == claim_id).first()
    if record:
        record.response_body = encoded
        db.commit()

    return result