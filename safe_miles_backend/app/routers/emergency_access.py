from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.rate_limit import RateLimitExceeded, enforce_rate_limit
from app.database.connection import get_db
from app.schemas.safety import EmergencyAccessRead
from app.services.emergency_access_service import EmergencyAccessError, read_access

router = APIRouter(prefix="/emergency-access", tags=["emergency-access"])

DbSession = Annotated[Session, Depends(get_db)]


@router.get("/{token}", response_model=EmergencyAccessRead)
def get_emergency_access(
    token: str,
    request: Request,
    db: DbSession,
) -> EmergencyAccessRead:
    """Public endpoint used by trusted contacts to view a shared emergency."""
    try:
        enforce_rate_limit(
            f"emergency-access:{request.client.host if request.client else 'unknown'}",
            limit=max(60, 30 * 2),
        )
    except RateLimitExceeded as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many requests. Try again shortly.",
        ) from exc
    try:
        return read_access(db, token)
    except EmergencyAccessError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="This emergency link is invalid, expired or revoked.",
        ) from exc
