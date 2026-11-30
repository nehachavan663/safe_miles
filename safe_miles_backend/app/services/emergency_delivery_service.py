import hashlib
import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.emergency_alert import EmergencyAlert
from app.models.emergency_delivery import EmergencyAlertDelivery
from app.models.enums import DeliveryChannel, DeliveryStatus
from app.models.trusted_contact import TrustedContact
from app.services.delivery_providers import provider_registry
from app.services.emergency_access_service import emergency_link


def _destination_key(channel: DeliveryChannel, recipient: str) -> str:
    normalized = recipient.strip().lower() if channel == DeliveryChannel.EMAIL else "".join(
        character for character in recipient if character.isdigit()
    )
    return hashlib.sha256(f"{channel.value}:{normalized}".encode("utf-8")).hexdigest()[:64]


def _channel_enabled(channel: DeliveryChannel) -> bool:
    if settings.SOS_DELIVERY_MODE in ("mock", "sandbox"):
        return True
    if channel == DeliveryChannel.SMS:
        return settings.SOS_SMS_ENABLED
    return settings.SOS_EMAIL_ENABLED


def _credentials_available() -> tuple[bool, str | None]:
    if settings.SOS_DELIVERY_MODE != "live":
        return True, None
    if _channel_enabled(DeliveryChannel.SMS) and (
        not settings.MSG91_AUTH_KEY or not settings.MSG91_TEMPLATE_ID
    ):
        return False, "MSG91 credentials are not configured."
    if _channel_enabled(DeliveryChannel.EMAIL) and (
        not settings.RESEND_API_KEY or not settings.RESEND_FROM_EMAIL
    ):
        return False, "Resend credentials are not configured."
    return True, None


def create_delivery_records(
    db: Session,
    alert: EmergencyAlert,
    contacts: list[TrustedContact],
    tokens: dict[uuid.UUID, tuple[str, datetime]],
) -> tuple[list[EmergencyAlertDelivery], str]:
    if settings.SOS_DELIVERY_MODE == "disabled":
        return [], "none"

    available, reason = _credentials_available()
    registry = provider_registry()
    created: list[EmergencyAlertDelivery] = []
    seen: set[tuple[DeliveryChannel, str]] = set()

    for contact in contacts:
        token_info = tokens.get(contact.id)
        if token_info is None:
            continue
        link = emergency_link(token_info[0])
        channels: list[tuple[DeliveryChannel, str | None]] = [
            (DeliveryChannel.SMS, contact.phone),
            (DeliveryChannel.EMAIL, contact.email),
        ]
        for channel, recipient in channels:
            if recipient is None or not _channel_enabled(channel):
                continue
            destination_key = _destination_key(channel, recipient)
            dedupe_key = (channel, destination_key)
            if dedupe_key in seen:
                continue
            seen.add(dedupe_key)
            exists = db.scalar(
                select(EmergencyAlertDelivery.id).where(
                    EmergencyAlertDelivery.emergency_alert_id == alert.id,
                    EmergencyAlertDelivery.channel == channel,
                    EmergencyAlertDelivery.destination_key == destination_key,
                )
            )
            if exists is not None:
                continue
            provider = registry[channel].name
            failure = not available
            created.append(
                EmergencyAlertDelivery(
                    emergency_alert_id=alert.id,
                    trusted_contact_id=contact.id,
                    destination_key=destination_key,
                    contact_name=contact.name,
                    channel=channel,
                    recipient=recipient,
                    provider=provider,
                    idempotency_key=f"{alert.id}:{channel.value}:{destination_key[:16]}",
                    status=DeliveryStatus.FAILED if failure else DeliveryStatus.QUEUED,
                    attempt_count=0,
                    failure_code="missing_credentials" if failure else None,
                    failure_reason=reason if failure else None,
                    failed_at=datetime.now(timezone.utc) if failure else None,
                )
            )
    db.add_all(created)
    db.flush()
    if not created:
        return [], "unavailable"
    return created, "failed" if not available else "queued"
