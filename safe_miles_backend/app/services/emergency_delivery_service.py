import hashlib
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.emergency_alert import EmergencyAlert
from app.models.emergency_delivery import EmergencyAlertDelivery
from app.models.enums import DeliveryChannel, DeliveryStatus
from app.models.trusted_contact import TrustedContact
from app.models.user import User
from app.schemas.safety import EmergencyDeliveryConfig
from app.services.delivery_providers import DeliveryTarget, ProviderResult, provider_registry
from app.services.emergency_access_service import (
    emergency_link,
    issue_replacement_token,
)


def _destination_key(channel: DeliveryChannel, recipient: str) -> str:
    normalized = (
        recipient.strip().lower()
        if channel == DeliveryChannel.EMAIL
        else "".join(character for character in recipient if character.isdigit())
    )
    return hashlib.sha256(f"{channel.value}:{normalized}".encode()).hexdigest()[:64]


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
        if settings.SOS_SMS_PROVIDER != "msg91":
            return False, "Live SMS delivery requires SOS_SMS_PROVIDER=msg91."
        if not settings.MSG91_AUTH_KEY or not settings.MSG91_TEMPLATE_ID:
            return False, "MSG91 credentials are not configured."
        return True, None
    if settings.SOS_EMAIL_PROVIDER == "resend":
        if not settings.RESEND_API_KEY or not settings.RESEND_FROM_EMAIL:
            return False, "Resend credentials are not configured."
        return True, None
    if settings.SOS_EMAIL_PROVIDER == "sendliberty":
        if not settings.SENDLIBERTY_API_KEY or not settings.SENDLIBERTY_FROM_EMAIL:
            return False, "Sendliberty credentials are not configured."
        return True, None
    return (
        False,
        "Live email delivery requires SOS_EMAIL_PROVIDER=resend or sendliberty.",
    )


def delivery_configuration() -> EmergencyDeliveryConfig:
    mode = settings.SOS_DELIVERY_MODE
    if settings.SOS_EMAIL_PROVIDER == "sendliberty":
        email_credentials = bool(
            settings.SENDLIBERTY_API_KEY and settings.SENDLIBERTY_FROM_EMAIL
        )
    elif settings.SOS_EMAIL_PROVIDER == "resend":
        email_credentials = bool(settings.RESEND_API_KEY and settings.RESEND_FROM_EMAIL)
    else:
        email_credentials = False
    sms_credentials = bool(settings.MSG91_AUTH_KEY and settings.MSG91_TEMPLATE_ID)
    email_provider_ready = settings.SOS_EMAIL_PROVIDER in ("resend", "sendliberty")
    sms_provider_ready = settings.SOS_SMS_PROVIDER == "msg91"

    if mode == "disabled":
        email_ready = False
        sms_ready = False
    elif mode in ("mock", "sandbox"):
        email_ready = True
        sms_ready = True
    else:
        email_ready = (
            settings.SOS_EMAIL_ENABLED and email_credentials and email_provider_ready
        )
        sms_ready = settings.SOS_SMS_ENABLED and sms_credentials and sms_provider_ready

    return EmergencyDeliveryConfig(
        delivery_mode=mode,
        email_provider=settings.SOS_EMAIL_PROVIDER,
        email_enabled=settings.SOS_EMAIL_ENABLED,
        email_credentials_configured=email_credentials,
        email_delivery_ready=email_ready,
        sms_enabled=settings.SOS_SMS_ENABLED,
        sms_credentials_configured=sms_credentials,
        sms_delivery_ready=sms_ready,
    )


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
                    failed_at=datetime.now(UTC) if not available else None,
                )
            )
    db.add_all(created)
    db.flush()
    return created


def _backoff_seconds(attempt_count: int) -> int:
    exponent = max(attempt_count - 1, 0)
    delay = settings.SOS_DELIVERY_RETRY_BASE_SECONDS * (2**exponent)
    return min(delay, settings.SOS_DELIVERY_RETRY_MAX_SECONDS)


def _apply_provider_result(
    delivery: EmergencyAlertDelivery,
    result: ProviderResult,
    now: datetime,
) -> None:
    if result.accepted:
        delivery.status = result.status
        delivery.provider_message_id = result.provider_message_id
        delivery.failure_code = None
        delivery.failure_reason = None
        delivery.next_retry_at = None
        delivery.failed_at = None
        if result.status == DeliveryStatus.DELIVERED:
            delivery.delivered_at = now
        return

    retryable = result.transient and delivery.attempt_count < settings.SOS_DELIVERY_MAX_ATTEMPTS
    delivery.status = DeliveryStatus.RETRYING if retryable else DeliveryStatus.FAILED
    delivery.failure_code = result.failure_code or "provider_rejected"
    delivery.failure_reason = result.failure_reason or "The provider did not accept the alert."
    delivery.failed_at = None if retryable else now
    if retryable:
        delay = _backoff_seconds(delivery.attempt_count)
        if result.retry_after_seconds is not None:
            delay = min(
                max(delay, result.retry_after_seconds),
                settings.SOS_DELIVERY_RETRY_MAX_SECONDS,
            )
        delivery.next_retry_at = now + timedelta(seconds=delay)
    else:
        delivery.next_retry_at = None


def _build_target(
    delivery: EmergencyAlertDelivery,
    *,
    owner_name: str,
    message: str,
    location_text: str,
    link: str | None,
    latitude: object | None = None,
    longitude: object | None = None,
    triggered_at: datetime | None = None,
) -> DeliveryTarget:
    latitude_text = str(latitude) if latitude is not None else None
    longitude_text = str(longitude) if longitude is not None else None
    maps_url = (
        "https://www.google.com/maps/search/?api=1&query="
        f"{latitude_text},{longitude_text}"
        if latitude_text is not None and longitude_text is not None
        else None
    )
    combined_location = (
        f"{latitude_text}, {longitude_text} ({maps_url})"
        if maps_url is not None
        else location_text
    )
    return DeliveryTarget(
        channel=delivery.channel,
        recipient=delivery.recipient,
        contact_name=delivery.contact_name or "Safe Miles contact",
        message=(
            f"Emergency alert from {owner_name}. {message} "
            f"Location: {combined_location}. Details: {link or 'unavailable'}"
        ),
        link=link or "",
        idempotency_key=delivery.idempotency_key or str(delivery.id),
        emergency_message=message,
        owner_name=owner_name,
        latitude=latitude_text,
        longitude=longitude_text,
        maps_url=maps_url,
        triggered_at=triggered_at,
    )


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
        contact_id: emergency_link(token_info[0]) for contact_id, token_info in tokens.items()
    }
    now = datetime.now(UTC)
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
        target = _build_target(
            delivery,
            owner_name=owner_name,
            message=message,
            location_text=location_text,
            link=link,
            latitude=alert.latitude,
            longitude=alert.longitude,
            triggered_at=alert.triggered_at or now,
        )
        delivery.status = DeliveryStatus.SENDING
        delivery.attempt_count = 1
        delivery.last_attempt_at = now
        try:
            result = registry[delivery.channel].send(target)
        except Exception:  # noqa: BLE001 - provider adapters must never crash alerting
            result = ProviderResult(
                accepted=False,
                failure_code="dispatch_error",
                failure_reason="The provider could not be reached.",
            )
        _apply_provider_result(delivery, result, now)

    db.commit()
    return summarize_delivery_state(deliveries)


def requeue_failed_deliveries(
    db: Session,
    alert_id: uuid.UUID,
) -> tuple[int, int]:
    """Requeue retryable failed deliveries for an alert.

    Returns ``(requeued, skipped)``. Deliveries that exhausted their retry
    budget or were never attempted are left untouched so an operator cannot
    accidentally create duplicate notifications.
    """
    now = datetime.now(UTC)
    deliveries = list(
        db.scalars(
            select(EmergencyAlertDelivery)
            .where(EmergencyAlertDelivery.emergency_alert_id == alert_id)
            .order_by(EmergencyAlertDelivery.created_at.asc())
        ).all()
    )
    requeued = 0
    skipped = 0
    for delivery in deliveries:
        if delivery.status not in {DeliveryStatus.FAILED, DeliveryStatus.RETRYING}:
            skipped += 1
            continue
        if delivery.attempt_count >= settings.SOS_DELIVERY_MAX_ATTEMPTS:
            skipped += 1
            continue
        delivery.status = DeliveryStatus.RETRYING
        delivery.next_retry_at = now
        delivery.failed_at = None
        requeued += 1
    db.commit()
    return requeued, skipped


def retry_due_deliveries(
    db: Session,
    *,
    alert_id: uuid.UUID | None = None,
    limit: int = 50,
) -> int:
    """Send deliveries whose retry time has arrived.

    Only existing delivery rows in ``retrying`` state are touched, so retries
    reuse the original idempotency key and can never create a second delivery
    notification for the same alert/channel/destination.
    """
    now = datetime.now(UTC)
    query = (
        select(EmergencyAlertDelivery)
        .where(
            EmergencyAlertDelivery.status == DeliveryStatus.RETRYING,
            EmergencyAlertDelivery.next_retry_at.is_not(None),
            EmergencyAlertDelivery.next_retry_at <= now,
        )
        .order_by(EmergencyAlertDelivery.next_retry_at.asc())
        .limit(limit)
        .with_for_update(skip_locked=True)
    )
    if alert_id is not None:
        query = query.where(EmergencyAlertDelivery.emergency_alert_id == alert_id)
    deliveries = list(db.scalars(query).all())
    if not deliveries:
        return 0

    registry = provider_registry()
    attempted = 0
    for delivery in deliveries:
        available, reason = _channel_credentials_available(delivery.channel)
        if not available:
            delivery.status = DeliveryStatus.FAILED
            delivery.failure_code = "missing_credentials"
            delivery.failure_reason = reason
            delivery.failed_at = now
            delivery.next_retry_at = None
            continue

        alert = db.get(EmergencyAlert, delivery.emergency_alert_id)
        owner = db.get(User, alert.user_id) if alert is not None else None
        contact = (
            db.get(TrustedContact, delivery.trusted_contact_id)
            if delivery.trusted_contact_id is not None
            else None
        )
        link: str | None = None
        if alert is not None and contact is not None:
            link = emergency_link(issue_replacement_token(db, alert, contact))

        location_text = "Location was not available on retry."
        if alert is not None and alert.latitude is not None and alert.longitude is not None:
            location_text = (
                f"{alert.latitude}, {alert.longitude} (captured when the alert was created)"
            )

        target = _build_target(
            delivery,
            owner_name=owner.full_name if owner is not None else "Safe Miles user",
            message=(
                alert.message
                if alert is not None and alert.message
                else "An emergency alert was raised."
            ),
            location_text=location_text,
            link=link,
            latitude=alert.latitude if alert is not None else None,
            longitude=alert.longitude if alert is not None else None,
            triggered_at=(alert.triggered_at if alert is not None else None) or now,
        )
        delivery.status = DeliveryStatus.SENDING
        delivery.attempt_count += 1
        delivery.last_attempt_at = now
        attempted += 1
        try:
            result = registry[delivery.channel].send(target)
        except Exception:  # noqa: BLE001 - provider adapters must never crash alerting
            result = ProviderResult(
                accepted=False,
                failure_code="dispatch_error",
                failure_reason="The provider could not be reached.",
                transient=True,
            )
        _apply_provider_result(delivery, result, now)

    db.commit()
    return attempted
