import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.dependencies import CurrentUser, MutationUser
from app.core.rate_limit import RateLimitExceeded, enforce_rate_limit
from app.database.connection import get_db
from app.models.emergency_delivery import EmergencyAlertDelivery
from app.schemas.safety import (
    EmergencyAlertCreate,
    EmergencyDeliveryRead,
    EmergencyAlertRead,
    EmergencyAlertResolution,
    EmergencyAlertResponse,
)
from app.services.emergency_service import (
    EmergencyAlertForbiddenError,
    EmergencyAlertNotFoundError,
    EmergencyAlertStateError,
    create_alert,
    list_my_alerts,
    resolve_alert,
)

router = APIRouter(prefix="/emergency-alerts", tags=["emergency-alerts"])

DbSession = Annotated[Session, Depends(get_db)]


@router.post(
    "",
    response_model=EmergencyAlertResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_emergency_alert(
    request: Request,
    payload: EmergencyAlertCreate,
    current_user: MutationUser,
    db: DbSession,
    idempotency_key: Annotated[str | None, Header(alias="Idempotency-Key")] = None,
) -> EmergencyAlertResponse:
    try:
        enforce_rate_limit(f"sos:{current_user.id}:{request.client.host if request.client else 'unknown'}")
    except RateLimitExceeded as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many emergency alerts. Try again shortly.",
        ) from exc
    if idempotency_key and len(idempotency_key) > 120:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid idempotency key."
        )
    try:
        (
            alert,
            count,
            deliveries,
            external_state,
            location_available,
            location_note,
        ) = create_alert(db, current_user, payload, idempotency_key=idempotency_key)
    except EmergencyAlertForbiddenError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found."
        ) from exc
    except EmergencyAlertStateError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    return EmergencyAlertResponse(
        alert=EmergencyAlertRead.model_validate(alert),
        in_app_notifications_created=count,
        external_delivery=external_state,
        deliveries=[EmergencyDeliveryRead.from_delivery(item) for item in deliveries],
        location_available=location_available,
        location_note=location_note,
    )


@router.get("/me", response_model=list[EmergencyAlertRead])
def list_my_emergency_alerts(
    current_user: CurrentUser,
    db: DbSession,
) -> list[EmergencyAlertRead]:
    items = list_my_alerts(db, current_user)
    return [EmergencyAlertRead.model_validate(item) for item in items]


@router.post("/{alert_id}/resolve", response_model=EmergencyAlertRead)
def resolve_emergency_alert(
    alert_id: uuid.UUID,
    payload: EmergencyAlertResolution,
    current_user: MutationUser,
    db: DbSession,
) -> EmergencyAlertRead:
    try:
        alert = resolve_alert(db, current_user, alert_id, payload)
    except EmergencyAlertNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Emergency alert not found."
        ) from exc
    except EmergencyAlertForbiddenError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Emergency alert not found."
        ) from exc
    except EmergencyAlertStateError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=str(exc)
        ) from exc
    return EmergencyAlertRead.model_validate(alert)
