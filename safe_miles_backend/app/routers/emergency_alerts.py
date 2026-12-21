import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import CurrentUser, MutationUser
from app.core.rate_limit import RateLimitExceeded, enforce_rate_limit
from app.database.connection import get_db
from app.schemas.safety import (
    EmergencyAlertCreate,
    EmergencyAlertDetail,
    EmergencyAlertRead,
    EmergencyAlertResolution,
    EmergencyAlertResponse,
    EmergencyDeliveryConfig,
    EmergencyDeliveryRead,
    EmergencyLocationInfo,
)
from app.services.emergency_delivery_service import delivery_configuration
from app.services.emergency_service import (
    EmergencyAlertConflictError,
    EmergencyAlertDuplicateError,
    EmergencyAlertForbiddenError,
    EmergencyAlertNotFoundError,
    EmergencyAlertStateError,
    create_alert,
    get_active_alert_detail,
    get_alert_detail,
    get_alert_location,
    list_alert_deliveries,
    list_my_alerts,
    resolve_alert,
)

router = APIRouter(prefix="/emergency-alerts", tags=["emergency-alerts"])

DbSession = Annotated[Session, Depends(get_db)]


def _alert_not_found() -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency alert not found.")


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
        enforce_rate_limit(
            f"sos:{current_user.id}:{request.client.host if request.client else 'unknown'}"
        )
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
            is_stale,
        ) = create_alert(db, current_user, payload, idempotency_key=idempotency_key)
    except EmergencyAlertForbiddenError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found."
        ) from exc
    except EmergencyAlertStateError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except (EmergencyAlertDuplicateError, EmergencyAlertConflictError) as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An emergency alert is already active for this account.",
        ) from exc
    return EmergencyAlertResponse(
        alert=EmergencyAlertRead.model_validate(alert),
        in_app_notifications_created=count,
        external_delivery=external_state,
        delivery_mode=settings.SOS_DELIVERY_MODE,
        deliveries=[EmergencyDeliveryRead.from_delivery(item) for item in deliveries],
        location_available=location_available,
        location_note=location_note,
        is_stale=is_stale,
    )


@router.get("/config", response_model=EmergencyDeliveryConfig)
def get_emergency_delivery_config(
    current_user: CurrentUser,
) -> EmergencyDeliveryConfig:
    del current_user
    return delivery_configuration()


@router.get("/me", response_model=list[EmergencyAlertRead])
def list_my_emergency_alerts(
    current_user: CurrentUser,
    db: DbSession,
) -> list[EmergencyAlertRead]:
    items = list_my_alerts(db, current_user)
    return [EmergencyAlertRead.model_validate(item) for item in items]


@router.get("/active", response_model=EmergencyAlertDetail | None)
def get_active_emergency_alert(
    current_user: CurrentUser,
    db: DbSession,
) -> EmergencyAlertDetail | None:
    return get_active_alert_detail(db, current_user)


@router.get("/{alert_id}", response_model=EmergencyAlertDetail)
def get_emergency_alert(
    alert_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbSession,
) -> EmergencyAlertDetail:
    try:
        return get_alert_detail(db, current_user, alert_id)
    except (EmergencyAlertNotFoundError, EmergencyAlertForbiddenError) as exc:
        raise _alert_not_found() from exc


@router.get("/{alert_id}/deliveries", response_model=list[EmergencyDeliveryRead])
def get_emergency_alert_deliveries(
    alert_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbSession,
) -> list[EmergencyDeliveryRead]:
    try:
        return list_alert_deliveries(db, current_user, alert_id)
    except (EmergencyAlertNotFoundError, EmergencyAlertForbiddenError) as exc:
        raise _alert_not_found() from exc


@router.get("/{alert_id}/location", response_model=EmergencyLocationInfo)
def get_emergency_alert_location(
    alert_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbSession,
) -> EmergencyLocationInfo:
    try:
        return get_alert_location(db, current_user, alert_id)
    except (EmergencyAlertNotFoundError, EmergencyAlertForbiddenError) as exc:
        raise _alert_not_found() from exc


@router.post("/{alert_id}/resolve", response_model=EmergencyAlertRead)
def resolve_emergency_alert(
    alert_id: uuid.UUID,
    payload: EmergencyAlertResolution,
    current_user: MutationUser,
    db: DbSession,
) -> EmergencyAlertRead:
    try:
        alert = resolve_alert(db, current_user, alert_id, payload)
    except (EmergencyAlertNotFoundError, EmergencyAlertForbiddenError) as exc:
        raise _alert_not_found() from exc
    except EmergencyAlertStateError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    return EmergencyAlertRead.model_validate(alert)
