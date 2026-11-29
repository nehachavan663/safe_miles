import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.booking import Booking
from app.models.emergency_alert import EmergencyAlert
from app.models.enums import BookingStatus, EmergencyAlertStatus
from app.models.ride import Ride
from app.models.user import User
from app.schemas.safety import EmergencyAlertCreate, EmergencyAlertResolution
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
    db: Session, user: User, payload: EmergencyAlertCreate
) -> tuple[EmergencyAlert, int]:
    if (payload.latitude is None) != (payload.longitude is None):
        raise EmergencyAlertStateError("Provide both latitude and longitude.")

    ride = None
    if payload.ride_id is not None:
        ride = db.get(Ride, payload.ride_id)
        if ride is None or not _is_participant(db, ride, user):
            raise EmergencyAlertForbiddenError

    alert = EmergencyAlert(
        user_id=user.id,
        ride_id=payload.ride_id,
        latitude=Decimal(payload.latitude) if payload.latitude is not None else None,
        longitude=Decimal(payload.longitude)
        if payload.longitude is not None
        else None,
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
    db.commit()
    db.refresh(alert)
    return alert, len(recipients)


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
