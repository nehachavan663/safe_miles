"""Apply provider delivery-status webhooks to SOS delivery records.

Webhooks are optional; when no secret is configured the corresponding endpoint
returns 503 instead of accepting unsigned updates. Every event is recorded once
by ``(provider, event_id)`` so retries from the provider cannot move a delivery
backwards or produce duplicate history entries.
"""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.emergency_delivery import EmergencyAlertDelivery
from app.models.emergency_webhook_event import EmergencyWebhookEvent
from app.models.enums import DeliveryStatus


def _record_event(db: Session, provider: str, event_id: str) -> bool:
    """Return True when the event is new, False when it was already applied."""
    if not event_id:
        return False
    existing = db.scalar(
        select(EmergencyWebhookEvent.id).where(
            EmergencyWebhookEvent.provider == provider,
            EmergencyWebhookEvent.event_id == event_id,
        )
    )
    if existing is not None:
        return False
    try:
        with db.begin_nested():
            db.add(EmergencyWebhookEvent(provider=provider, event_id=event_id))
            db.flush()
    except IntegrityError:
        return False
    return True


def _delivery_by_provider_id(
    db: Session, provider_message_id: str
) -> EmergencyAlertDelivery | None:
    if not provider_message_id:
        return None
    return db.scalar(
        select(EmergencyAlertDelivery).where(
            EmergencyAlertDelivery.provider_message_id == provider_message_id
        )
    )


def _apply_status(
    db: Session,
    delivery: EmergencyAlertDelivery,
    status: DeliveryStatus,
    *,
    failure_code: str | None = None,
    failure_reason: str | None = None,
) -> None:
    now = datetime.now(UTC)
    delivery.status = status
    if status == DeliveryStatus.DELIVERED:
        delivery.delivered_at = now
        delivery.failed_at = None
        delivery.failure_code = None
        delivery.failure_reason = None
        delivery.next_retry_at = None
    elif status in {DeliveryStatus.FAILED, DeliveryStatus.UNDELIVERABLE}:
        delivery.failed_at = now
        delivery.failure_code = failure_code or delivery.failure_code or "provider_rejected"
        delivery.failure_reason = failure_reason or delivery.failure_reason
        delivery.next_retry_at = None
    elif status == DeliveryStatus.RETRYING:
        delivery.failed_at = None
        delivery.next_retry_at = now + timedelta(seconds=settings.SOS_DELIVERY_RETRY_BASE_SECONDS)
    else:
        delivery.next_retry_at = None


_RESEND_STATUS = {
    "email.sent": DeliveryStatus.SENT,
    "email.delivered": DeliveryStatus.DELIVERED,
    "email.delivery_delayed": DeliveryStatus.RETRYING,
    "email.bounced": DeliveryStatus.UNDELIVERABLE,
    "email.complained": DeliveryStatus.FAILED,
    "email.failed": DeliveryStatus.FAILED,
    "email.suppressed": DeliveryStatus.UNDELIVERABLE,
}

_MSG91_STATUS = {
    "sent": DeliveryStatus.SENT,
    "submitted": DeliveryStatus.SENT,
    "accepted": DeliveryStatus.ACCEPTED,
    "queued": DeliveryStatus.QUEUED,
    "delivered": DeliveryStatus.DELIVERED,
    "read": DeliveryStatus.DELIVERED,
    "failed": DeliveryStatus.FAILED,
    "rejected": DeliveryStatus.FAILED,
    "undelivered": DeliveryStatus.UNDELIVERABLE,
    "bounced": DeliveryStatus.UNDELIVERABLE,
}


def apply_resend_event(
    db: Session,
    event_id: str,
    payload: dict[str, object],
) -> bool:
    """Apply a Resend (Svix) webhook payload. Returns True when state changed."""
    if not _record_event(db, "resend", event_id):
        return False
    event_type = str(payload.get("type") or "").lower()
    status = _RESEND_STATUS.get(event_type)
    if status is None:
        db.commit()
        return False
    data = payload.get("data")
    if not isinstance(data, dict):
        db.commit()
        return False
    message_id = data.get("email_id") or data.get("id")
    delivery = _delivery_by_provider_id(db, str(message_id or ""))
    if delivery is None:
        db.commit()
        return False
    reason = data.get("reason") or payload.get("message")
    _apply_status(
        db,
        delivery,
        status,
        failure_code="provider_bounced" if status == DeliveryStatus.UNDELIVERABLE else None,
        failure_reason=str(reason) if reason else None,
    )
    db.commit()
    return True


def apply_msg91_event(
    db: Session,
    event_id: str,
    payload: dict[str, object],
) -> bool:
    """Apply a MSG91 status webhook payload. Returns True when state changed."""
    if not _record_event(db, "msg91", event_id):
        return False
    status = _MSG91_STATUS.get(str(payload.get("status") or "").lower())
    if status is None:
        db.commit()
        return False
    message_id = (
        payload.get("message_id") or payload.get("request_id") or payload.get("provider_message_id")
    )
    delivery = _delivery_by_provider_id(db, str(message_id or ""))
    if delivery is None:
        db.commit()
        return False
    reason = payload.get("reason") or payload.get("failure_reason")
    _apply_status(
        db,
        delivery,
        status,
        failure_code="provider_bounced" if status == DeliveryStatus.UNDELIVERABLE else None,
        failure_reason=str(reason) if reason else None,
    )
    db.commit()
    return True


def event_identifier(headers: dict[str, str], payload: dict[str, object]) -> str:
    """Derive a stable event id from headers, falling back to payload fields."""
    for key in ("svix-id", "x-event-id", "x-request-id"):
        value = headers.get(key)
        if value:
            return value[:120]
    for key in ("event_id", "id", "message_id", "request_id"):
        value = payload.get(key)
        if value:
            return str(value)[:120]
    return uuid.uuid4().hex
