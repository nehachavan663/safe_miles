import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.booking import Booking
from app.models.emergency_alert import EmergencyAlert
from app.models.emergency_delivery import EmergencyAlertDelivery
from app.models.enums import BookingStatus, EmergencyAlertStatus, UserRole
from app.models.ride import Ride
from app.models.trip_location import TripLocation
from app.models.trusted_contact import TrustedContact
from app.models.user import User
from app.schemas.safety import EmergencyAlertCreate, EmergencyAlertResolution
from app.services.emergency_access_service import issue_tokens
from app.services.emergency_delivery_service import create_delivery_records
from app.services.notification_service import notify_many
from app.services.trip_service import _is_participant


class EmergencyAlertForbiddenError(Exception):
    pass


class EmergencyAlertNotFoundError(Exception):
    pass


class EmergencyAlertStateError(Exception):
    pass


def _active_alert(db: Session, alert_id: uuid.UUID) -> EmergencyAlert:
    alert = db.get(EmergencyAlert, alert_id)
    if alert is None:
        raise EmergencyAlertNotFoundError
    return alert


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
]:
    if idempotency_key:
        existing = db.scalar(
            select(EmergencyAlert).where(
                EmergencyAlert.user_id == user.id,
                EmergencyAlert.idempotency_key == idempotency_key,
            )
        )
        if existing is not None:
            deliveries = list(
                db.scalars(
                    select(EmergencyAlertDelivery).where(
                        EmergencyAlertDelivery.emergency_alert_id == existing.id
                    )
                ).all()
            )
            state = "none" if not deliveries else "queued"
            return existing, 0, deliveries, state, existing.latitude is not None, None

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
            location_recorded_at = latest.recorded_at
            age = datetime.now(timezone.utc) - latest.recorded_at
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
        payload.message
        or "An emergency alert was raised. Check your notifications for details.",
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
    external_state = "none"
    if settings.SOS_DELIVERY_MODE != "disabled":
        contacts = list(
            db.scalars(
                select(TrustedContact)
                .where(TrustedContact.user_id == user.id)
                .order_by(TrustedContact.is_primary.desc(), TrustedContact.created_at.desc())
            ).all()
        )
        tokens = issue_tokens(db, alert, contacts)
        deliveries, external_state = create_delivery_records(db, alert, contacts, tokens)

    db.commit()
    db.refresh(alert)
    return (
        alert,
        len(recipients),
        deliveries,
        external_state,
        alert.latitude is not None,
        location_note,
    )


def list_my_alerts(db: Session, user: User) -> list[EmergencyAlert]:
    query = (
        select(EmergencyAlert)
        .where(EmergencyAlert.user_id == user.id)
        .order_by(EmergencyAlert.triggered_at.desc(), EmergencyAlert.id.desc())
    )
    return list(db.scalars(query).all())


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
    alert.resolved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(alert)
    return alert
