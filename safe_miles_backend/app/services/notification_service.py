import uuid

from sqlalchemy.orm import Session

from app.models.notification import Notification
from app.services.preference_service import notification_allowed


def notify(
    db: Session,
    user_id: uuid.UUID,
    notification_type: str,
    title: str,
    message: str,
    reference_id: str | None = None,
) -> Notification | None:
    if not notification_allowed(db, user_id, notification_type):
        return None

    notification = Notification(
        user_id=user_id,
        type=notification_type,
        title=title,
        message=message,
        reference_id=reference_id,
    )
    db.add(notification)
    return notification


def notify_many(
    db: Session,
    user_ids: list[uuid.UUID],
    notification_type: str,
    title: str,
    message: str,
    reference_id: str | None = None,
) -> None:
    for user_id in dict.fromkeys(user_ids):
        notify(db, user_id, notification_type, title, message, reference_id)
