import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import CurrentUser, MutationUser
from app.database.connection import get_db
from app.schemas.booking import NotificationRead
from app.services.booking_service import (
    RideForbiddenError,
    list_notifications,
    mark_all_notifications_read,
    mark_notification_read,
)

router = APIRouter(prefix="/notifications", tags=["notifications"])

DbSession = Annotated[Session, Depends(get_db)]


@router.get(
    "",
    response_model=list[NotificationRead],
    summary="List the caller's booking notifications",
)
def list_notifications_endpoint(
    current_user: CurrentUser,
    db: DbSession,
) -> list[NotificationRead]:
    items = list_notifications(db, current_user)
    return [NotificationRead.model_validate(item) for item in items]


@router.post(
    "/read-all",
    response_model=list[NotificationRead],
    summary="Mark all of the caller's notifications as read",
)
def mark_all_notifications_read_endpoint(
    current_user: MutationUser,
    db: DbSession,
) -> list[NotificationRead]:
    items = mark_all_notifications_read(db, current_user)
    return [NotificationRead.model_validate(item) for item in items]


@router.post(
    "/{notification_id}/read",
    response_model=NotificationRead,
    summary="Mark one notification as read",
)
def mark_notification_read_endpoint(
    notification_id: uuid.UUID,
    current_user: MutationUser,
    db: DbSession,
) -> NotificationRead:
    try:
        notification = mark_notification_read(db, current_user, notification_id)
    except RideForbiddenError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found."
        ) from exc
    return NotificationRead.model_validate(notification)
