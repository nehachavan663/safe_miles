import hashlib
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.emergency_alert import EmergencyAlert
from app.models.emergency_delivery import EmergencyAlertDelivery
from app.models.enums import DeliveryChannel, DeliveryStatus
from app.models.trusted_contact import TrustedContact
from app.services.delivery_providers import DeliveryTarget, ProviderResult, provider_registry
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


def _channel_credentials_available(channel: DeliveryChannel) -> tuple[bool, str | None]:
    if settings.SOS_DELIVERY_MODE != "live":
        return True, None
    if channel == DeliveryChannel.SMS:
        if not settings.MSG91_AUTH_KEY or not settings.MSG91_TEMPLATE_ID:
            return False, "MSG91 credentials are not configured."
        return True, None
    if not settings.RESEND_API_KEY or not settings.RESEND_FROM_EMAIL:
        return False, "Resend credentials are not configured."
    return True, None


def summarize_delivery_state(
    deliveries: list[EmergencyAlertDelivery],
) -> str:
    if not deliveries:
        return "none"
    statuses = {delivery.status for delivery in deliveries}
    failed = statuses & {DeliveryStatus.FAILED, DeliveryStatus.UNDELIVERABLE}
    retrying = statuses & {DeliveryStatus.RETRYING}
    confirmed = statuses & {
        DeliveryStatus.ACCEPTED,
        DeliveryStatus.SENT,
        DeliveryStatus.DELIVERED,
    }
    if statuses <= {DeliveryStatus.DELIVERED}:
        return "delivered"
    if confirmed and not failed and not retrying:
        return "accepted"
    if (failed or retrying) and not confirmed:
        return "failed" if failed else "queued"
    if (failed or retrying) and confirmed:
        return "partial"
    return "queued"


def create_delivery_records(
    db: Session,
    alert: EmergencyAlert,
    contacts: list[TrustedContact],
    tokens: dict[uuid.UUID, tuple[str, datetime]],
) -> list[EmergencyAlertDelivery]:
    if settings.SOS_DELIVERY_MODE == "disabled":
        return []

    registry = provider_registry()
    created: list[EmergencyAlertDelivery] = []
    seen: set[tuple[DeliveryChannel, str]] = set()

    for contact in contacts:
        if contact.id not in tokens:
            continue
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
            available, reason = _channel_credentials_available(channel)
            created.append(
                EmergencyAlertDelivery(
                    emergency_alert_id=alert.id,
                    trusted_contact_id=contact.id,
                    destination_key=destination_key,
                    contact_name=contact.name,
                    channel=channel,
                    recipient=recipient,
                    provider=registry[channel].name,
                    idempotency_key=f"{alert.id}:{channel.value}:{destination_key[:16]}",
                    status=DeliveryStatus.FAILED if not available else DeliveryStatus.QUEUED,
                    attempt_count=0,
                    failure_code="missing_credentials" if not available else None,
                    failure_reason=reason if not available else None,
                    failed_at=datetime.now(timezone.utc) if not available else None,
                )
            )
    db.add_all(created)
    db.flush()
    return created


def dispatch_delivery_records(
    db: Session,
    alert: EmergencyAlert,
    deliveries: list[EmergencyAlertDelivery],
    tokens: dict[uuid.UUID, tuple[str, datetime]],
    *,
    owner_name: str,
    location_text: str,
) -> str:
    if not deliveries:
        return "none" if settings.SOS_DELIVERY_MODE == "disabled" else "unavailable"

    registry = provider_registry()
    links_by_contact = {
        contact_id: emergency_link(token_info[0])
        for contact_id, token_info in tokens.items()
    }
    now = datetime.now(timezone.utc)
    message = alert.message or "An emergency alert was raised."

    for delivery in deliveries:
        if delivery.status != DeliveryStatus.QUEUED or delivery.attempt_count:
            continue
        available, reason = _channel_credentials_available(delivery.channel)
        if not available:
            delivery.status = DeliveryStatus.FAILED
            delivery.failure_code = "missing_credentials"
            delivery.failure_reason = reason
            delivery.failed_at = now
            continue

        link = (
            links_by_contact.get(delivery.trusted_contact_id)
            if delivery.trusted_contact_id is not None
            else None
        )
        target = DeliveryTarget(
            channel=delivery.channel,
            recipient=delivery.recipient,
            contact_name=delivery.contact_name or "Safe Miles contact",
            message=(
                f"Emergency alert from {owner_name}. {message} "
                f"Location: {location_text}. Details: {link or 'unavailable'}"
            ),
            link=link or "",
            idempotency_key=delivery.idempotency_key or str(delivery.id),
        )
        delivery.status = DeliveryStatus.SENDING
        delivery.attempt_count = 1
        delivery.last_attempt_at = now
        try:
            result = registry[delivery.channel].send(target)
        except Exception:
            result = ProviderResult(
                accepted=False,
                failure_code="dispatch_error",
                failure_reason="The provider could not be reached.",
            )
        if result.accepted:
            delivery.status = result.status
            delivery.provider_message_id = result.provider_message_id
            delivery.failure_code = None
            delivery.failure_reason = None
            if result.status == DeliveryStatus.DELIVERED:
                delivery.delivered_at = now
            continue

        delivery.status = (
            DeliveryStatus.RETRYING
            if result.transient
            else DeliveryStatus.FAILED
        )
        delivery.failure_code = result.failure_code or "provider_rejected"
        delivery.failure_reason = (
            result.failure_reason or "The provider did not accept the alert."
        )
        delivery.failed_at = None if result.transient else now
        if result.transient:
            delivery.next_retry_at = now + timedelta(
                seconds=settings.SOS_DELIVERY_RETRY_BASE_SECONDS
            )

    db.commit()
    return summarize_delivery_state(deliveries)
