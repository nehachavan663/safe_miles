from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database.connection import get_db
from app.services.delivery_providers import (
    verify_shared_signature,
    verify_svix_signature,
)
from app.services.emergency_webhook_service import (
    apply_msg91_event,
    apply_resend_event,
    event_identifier,
)

router = APIRouter(prefix="/emergency-delivery/webhooks", tags=["emergency-delivery"])

DbSession = Annotated[Session, Depends(get_db)]


def _headers(request: Request) -> dict[str, str]:
    return {key.lower(): value for key, value in request.headers.items()}


@router.post("/resend")
async def resend_webhook(request: Request, db: DbSession) -> dict[str, str]:
    secret = settings.RESEND_WEBHOOK_SECRET
    if not secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Resend webhooks are not configured.",
        )
    raw_body = await request.body()
    headers = _headers(request)
    try:
        payload = verify_svix_signature(raw_body, headers, secret)
    except (ValueError, TypeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid webhook signature.",
        ) from exc
    event_id = event_identifier(headers, payload)
    changed = apply_resend_event(db, event_id, payload)
    return {"status": "applied" if changed else "ignored"}


@router.post("/msg91")
async def msg91_webhook(request: Request, db: DbSession) -> dict[str, str]:
    secret = settings.SOS_WEBHOOK_SECRET
    if not secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="MSG91 webhooks are not configured.",
        )
    raw_body = await request.body()
    headers = _headers(request)
    try:
        payload = verify_shared_signature(raw_body, headers, secret)
    except (ValueError, TypeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid webhook signature.",
        ) from exc
    event_id = event_identifier(headers, payload)
    changed = apply_msg91_event(db, event_id, payload)
    return {"status": "applied" if changed else "ignored"}
