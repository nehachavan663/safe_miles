import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.booking import Booking
from app.models.emergency_alert import EmergencyAlert
from app.models.emergency_delivery import EmergencyAlertDelivery
from app.models.emergency_token import EmergencyAccessToken
from app.models.enums import (
    BookingStatus,
    DeliveryChannel,
    DeliveryStatus,
    EmergencyAlertStatus,
    UserRole,
)
from app.models.ride import Ride
from app.models.trip_location import TripLocation
from app.models.trusted_contact import TrustedContact
from app.models.user import User
from app.schemas.safety import (
    AdminDeliveryCounts,
    AdminEmergencyAlertRead,
    AdminRetryResult,
    EmergencyAccessSummary,
    EmergencyAlertCreate,
    EmergencyAlertDetail,
    EmergencyAlertRead,
    EmergencyAlertResolution,
    EmergencyDeliveryRead,
    EmergencyLocationInfo,
)
from app.services.emergency_access_service import issue_tokens, revoke_alert_tokens
from app.services.emergency_delivery_service import (
    create_delivery_records,
    dispatch_delivery_records,
    requeue_failed_deliveries,
    retry_due_deliveries,
    summarize_delivery_state,
)
from app.services.notification_service import notify_many
from app.services.trip_service import _is_participant


class EmergencyAlertForbiddenError(Exception):
    pass


class EmergencyAlertNotFoundError(Exception):
    pass


class EmergencyAlertStateError(Exception):
    pass


class EmergencyAlertDuplicateError(Exception):
    pass


class EmergencyAlertConflictError(Exception):
    pass


def _active_alert(db: Session, alert_id: uuid.UUID) -> EmergencyAlert:
    alert = db.get(EmergencyAlert, alert_id)
    if alert is None:
        raise EmergencyAlertNotFoundError
    return alert


def _owned_alert(db: Session, user: User, alert_id: uuid.UUID) -> EmergencyAlert:
    alert = _active_alert(db, alert_id)
    if alert.user_id != user.id:
        raise EmergencyAlertForbiddenError
    return alert


def _deliveries(db: Session, alert_id: uuid.UUID) -> list[EmergencyAlertDelivery]:
    return list(
        db.scalars(
            select(EmergencyAlertDelivery)
            .where(EmergencyAlertDelivery.emergency_alert_id == alert_id)
            .order_by(EmergencyAlertDelivery.created_at.asc(), EmergencyAlertDelivery.id.asc())
        ).all()
    )


def location_info(alert: EmergencyAlert) -> EmergencyLocationInfo:
    available = alert.latitude is not None and alert.longitude is not None
    info = EmergencyLocationInfo(
        available=available,
        latitude=alert.latitude,
        longitude=alert.longitude,
        accuracy=alert.location_accuracy,
        recorded_at=alert.location_recorded_at,
        is_stale=False,
        note="No authorized location was available when this alert was created.",
    )
    if not available:
        return info
    if alert.location_recorded_at is None:
        info.note = "Location was supplied by the user when the alert was created."
        return info
    now = datetime.now(UTC)
    info.is_stale = now - alert.location_recorded_at > timedelta(
        minutes=settings.SOS_LOCATION_STALE_MINUTES
    )
    info.note = (
        "Last shared location is stale and must not be treated as live."
        if info.is_stale
        else "Using the latest location this user authorized for this trip."
    )
    return info


def _access_summary(db: Session, alert_id: uuid.UUID) -> EmergencyAccessSummary:
    tokens = list(
        db.scalars(
            select(EmergencyAccessToken).where(EmergencyAccessToken.emergency_alert_id == alert_id)
        ).all()
    )
    now = datetime.now(UTC)
    revoked = [item for item in tokens if item.revoked_at is not None]
    expired = [item for item in tokens if item.revoked_at is None and item.expires_at <= now]
    active = [item for item in tokens if item.revoked_at is None and item.expires_at > now]
    return EmergencyAccessSummary(
        issued=len(tokens),
        active=len(active),
        revoked=len(revoked),
        expired=len(expired),
    )


def _detail(db: Session, alert: EmergencyAlert) -> EmergencyAlertDetail:
    deliveries = _deliveries(db, alert.id)
    return EmergencyAlertDetail(
        alert=EmergencyAlertRead.model_validate(alert),
        deliveries=[EmergencyDeliveryRead.from_delivery(item) for item in deliveries],
        external_delivery=summarize_delivery_state(deliveries),
        delivery_mode=settings.SOS_DELIVERY_MODE,
        location=location_info(alert),
        access=_access_summary(db, alert.id),
    )


def create_alert(
    db: Session,
    user: User,
    payload: EmergencyAlertCreate,
    *,
    idempotency_key: str | None = None,
) -> tuple[
    EmergencyAlert,
    int,
    list[EmergencyAlertDelivery],
    str,
    bool,
    str | None,
    bool,
]:
    if idempotency_key:
        conflict = db.scalar(
            select(EmergencyAlert.id).where(
                EmergencyAlert.idempotency_key == idempotency_key,
                EmergencyAlert.user_id != user.id,
            )
        )
        if conflict is not None:
            raise EmergencyAlertConflictError
        existing = db.scalar(
            select(EmergencyAlert).where(
                EmergencyAlert.user_id == user.id,
                EmergencyAlert.idempotency_key == idempotency_key,
            )
        )
        if existing is not None:
            deliveries = _deliveries(db, existing.id)
            return (
                existing,
                0,
                deliveries,
                summarize_delivery_state(deliveries),
                existing.latitude is not None,
                None,
                location_info(existing).is_stale,
            )

    already_active = db.scalar(
        select(EmergencyAlert.id).where(
            EmergencyAlert.user_id == user.id,
            EmergencyAlert.status == EmergencyAlertStatus.ACTIVE,
        )
    )
    if already_active is not None:
        raise EmergencyAlertDuplicateError

    if (payload.latitude is None) != (payload.longitude is None):
        raise EmergencyAlertStateError("Provide both latitude and longitude.")

    ride = None
    if payload.ride_id is not None:
        ride = db.get(Ride, payload.ride_id)
        if ride is None or not _is_participant(db, ride, user):
            raise EmergencyAlertForbiddenError

    location_recorded_at = None
    location_accuracy = None
    location_note = "No authorized location was available when this alert was created."
    latitude = Decimal(payload.latitude) if payload.latitude is not None else None
    longitude = Decimal(payload.longitude) if payload.longitude is not None else None
    if latitude is not None and longitude is not None:
        location_accuracy = Decimal(payload.accuracy) if payload.accuracy is not None else None
        location_note = "Location was supplied by the user when the alert was created."
    elif ride is not None:
        latest = db.scalar(
            select(TripLocation)
            .where(TripLocation.ride_id == ride.id, TripLocation.user_id == user.id)
            .order_by(TripLocation.recorded_at.desc(), TripLocation.id.desc())
            .limit(1)
        )
        if latest is not None:
            latitude = latest.latitude
            longitude = latest.longitude
            location_accuracy = latest.accuracy
            location_recorded_at = latest.recorded_at
            age = datetime.now(UTC) - latest.recorded_at
            location_note = (
                "Last shared location is stale and must not be treated as live."
                if age.total_seconds() > settings.SOS_LOCATION_STALE_MINUTES * 60
                else "Using the latest location this user authorized for this trip."
            )

    alert = EmergencyAlert(
        user_id=user.id,
        ride_id=payload.ride_id,
        latitude=latitude,
        longitude=longitude,
        location_recorded_at=location_recorded_at,
        location_accuracy=location_accuracy,
        idempotency_key=idempotency_key,
        message=payload.message,
        status=EmergencyAlertStatus.ACTIVE,
    )
    db.add(alert)
    db.flush()

    recipients: list[uuid.UUID] = [user.id]
    if ride is not None:
        participants = db.scalars(
            select(Booking.passenger_id).where(
                Booking.ride_id == ride.id,
                Booking.status.in_([BookingStatus.CONFIRMED, BookingStatus.COMPLETED]),
            )
        ).all()
        recipients.extend(participants)
        recipients.append(ride.driver_id)

    recipients = list(dict.fromkeys(recipients))
    notify_many(
        db,
        recipients,
        "emergency_alert",
        "Emergency alert",
        payload.message or "An emergency alert was raised. Check your notifications for details.",
        str(alert.id),
    )

    admins = db.scalars(
        select(User.id).where(User.role == UserRole.ADMIN, User.is_active.is_(True))
    ).all()
    if admins:
        notify_many(
            db,
            list(admins),
            "admin_emergency_alert",
            "Emergency alert raised",
            f"An emergency alert was raised by {user.full_name}. Open the admin console to review it.",
            str(alert.id),
        )

    deliveries: list[EmergencyAlertDelivery] = []
    tokens: dict[uuid.UUID, tuple[str, datetime]] = {}
    if settings.SOS_DELIVERY_MODE != "disabled":
        contacts = list(
            db.scalars(
                select(TrustedContact)
                .where(TrustedContact.user_id == user.id)
                .order_by(TrustedContact.is_primary.desc(), TrustedContact.created_at.desc())
            ).all()
        )
        tokens = issue_tokens(db, alert, contacts)
        deliveries = create_delivery_records(db, alert, contacts, tokens)

    db.commit()
    if deliveries:
        try:
            external_state = dispatch_delivery_records(
                db,
                alert,
                deliveries,
                tokens,
                owner_name=user.full_name,
                location_text=location_note,
            )
        except Exception:  # noqa: BLE001 - alert creation must survive dispatch errors
            db.rollback()
            external_state = summarize_delivery_state(_deliveries(db, alert.id))
    elif settings.SOS_DELIVERY_MODE == "disabled":
        external_state = "none"
    else:
        external_state = "unavailable"
    db.refresh(alert)
    return (
        alert,
        len(recipients),
        deliveries,
        external_state,
        alert.latitude is not None,
        location_note,
        location_info(alert).is_stale,
    )


def list_my_alerts(db: Session, user: User) -> list[EmergencyAlert]:
    query = (
        select(EmergencyAlert)
        .where(EmergencyAlert.user_id == user.id)
        .order_by(EmergencyAlert.triggered_at.desc(), EmergencyAlert.id.desc())
    )
    return list(db.scalars(query).all())


def get_active_alert_detail(db: Session, user: User) -> EmergencyAlertDetail | None:
    alert = db.scalar(
        select(EmergencyAlert)
        .where(
            EmergencyAlert.user_id == user.id,
            EmergencyAlert.status == EmergencyAlertStatus.ACTIVE,
        )
        .order_by(EmergencyAlert.triggered_at.desc(), EmergencyAlert.id.desc())
        .limit(1)
    )
    return None if alert is None else _detail(db, alert)


def get_alert_detail(db: Session, user: User, alert_id: uuid.UUID) -> EmergencyAlertDetail:
    return _detail(db, _owned_alert(db, user, alert_id))


def list_alert_deliveries(
    db: Session, user: User, alert_id: uuid.UUID
) -> list[EmergencyDeliveryRead]:
    _owned_alert(db, user, alert_id)
    return [EmergencyDeliveryRead.from_delivery(item) for item in _deliveries(db, alert_id)]


def get_alert_location(db: Session, user: User, alert_id: uuid.UUID) -> EmergencyLocationInfo:
    return location_info(_owned_alert(db, user, alert_id))


def resolve_alert(
    db: Session,
    user: User,
    alert_id: uuid.UUID,
    payload: EmergencyAlertResolution,
    *,
    is_admin: bool = False,
) -> EmergencyAlert:
    alert = _active_alert(db, alert_id)
    if not is_admin and alert.user_id != user.id:
        raise EmergencyAlertForbiddenError
    if alert.status != EmergencyAlertStatus.ACTIVE:
        raise EmergencyAlertStateError("This alert has already been resolved.")
    alert.status = EmergencyAlertStatus(payload.status)
    alert.resolved_at = datetime.now(UTC)
    db.commit()
    revoke_alert_tokens(db, alert.id)
    db.refresh(alert)
    return alert


def _delivery_counts(
    db: Session,
    alert_ids: list[uuid.UUID],
) -> dict[uuid.UUID, AdminDeliveryCounts]:
    if not alert_ids:
        return {}
    rows = db.execute(
        select(
            EmergencyAlertDelivery.emergency_alert_id,
            EmergencyAlertDelivery.channel,
            EmergencyAlertDelivery.status,
            func.count(EmergencyAlertDelivery.id),
        )
        .where(EmergencyAlertDelivery.emergency_alert_id.in_(alert_ids))
        .group_by(
            EmergencyAlertDelivery.emergency_alert_id,
            EmergencyAlertDelivery.channel,
            EmergencyAlertDelivery.status,
        )
    ).all()

    counts = {alert_id: AdminDeliveryCounts() for alert_id in alert_ids}
    for alert_id, channel, delivery_status, total in rows:
        item = counts[alert_id]
        if channel == DeliveryChannel.SMS:
            item.sms += int(total)
        elif channel == DeliveryChannel.EMAIL:
            item.email += int(total)
        if delivery_status in {
            DeliveryStatus.PENDING,
            DeliveryStatus.QUEUED,
            DeliveryStatus.SENDING,
        }:
            item.pending += int(total)
        elif delivery_status in {DeliveryStatus.ACCEPTED, DeliveryStatus.SENT}:
            item.accepted += int(total)
        elif delivery_status == DeliveryStatus.DELIVERED:
            item.confirmed += int(total)
        elif delivery_status in {DeliveryStatus.FAILED, DeliveryStatus.UNDELIVERABLE}:
            item.failed += int(total)
        elif delivery_status == DeliveryStatus.RETRYING:
            item.retrying += int(total)
    return counts


def _active_token_counts(
    db: Session,
    alert_ids: list[uuid.UUID],
) -> dict[uuid.UUID, int]:
    if not alert_ids:
        return {}
    now = datetime.now(UTC)
    rows = db.execute(
        select(
            EmergencyAccessToken.emergency_alert_id,
            func.count(EmergencyAccessToken.id),
        )
        .where(
            EmergencyAccessToken.emergency_alert_id.in_(alert_ids),
            EmergencyAccessToken.revoked_at.is_(None),
            EmergencyAccessToken.expires_at > now,
        )
        .group_by(EmergencyAccessToken.emergency_alert_id)
    ).all()
    return {alert_id: int(total) for alert_id, total in rows}


def list_alert_monitoring(db: Session) -> list[AdminEmergencyAlertRead]:
    """Return admin alert monitoring data with aggregated delivery counts."""
    alerts = list(
        db.scalars(select(EmergencyAlert).order_by(EmergencyAlert.triggered_at.desc())).all()
    )
    if not alerts:
        return []

    alert_ids = [alert.id for alert in alerts]
    counts = _delivery_counts(db, alert_ids)
    tokens = _active_token_counts(db, alert_ids)
    users = {
        user.id: user
        for user in db.scalars(
            select(User).where(User.id.in_({alert.user_id for alert in alerts}))
        ).all()
    }

    return [
        AdminEmergencyAlertRead(
            alert=EmergencyAlertRead.model_validate(alert),
            display_name=(
                users[alert.user_id].full_name if alert.user_id in users else "Safe Miles user"
            ),
            location_available=alert.latitude is not None and alert.longitude is not None,
            resolution_status=alert.status,
            counts=counts.get(alert.id, AdminDeliveryCounts()),
            active_tokens=tokens.get(alert.id, 0),
        )
        for alert in alerts
    ]


def admin_retry_alert_deliveries(db: Session, alert_id: uuid.UUID) -> AdminRetryResult:
    """Requeue and immediately retry an alert's failed deliveries."""
    alert = db.get(EmergencyAlert, alert_id)
    if alert is None:
        raise EmergencyAlertNotFoundError
    requeued, skipped = requeue_failed_deliveries(db, alert_id)
    if requeued:
        retry_due_deliveries(db, alert_id=alert_id)
    return AdminRetryResult(requeued=requeued, skipped=skipped)
