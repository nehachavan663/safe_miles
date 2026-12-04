import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.emergency_alert import EmergencyAlert
from app.models.emergency_token import EmergencyAccessToken
from app.models.trusted_contact import TrustedContact
from app.models.user import User
from app.schemas.safety import EmergencyAccessRead


class EmergencyAccessError(Exception):
    pass


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def issue_tokens(
    db: Session,
    alert: EmergencyAlert,
    contacts: list[TrustedContact],
) -> dict[uuid.UUID, tuple[str, datetime]]:
    expires_at = datetime.now(UTC) + timedelta(hours=settings.EMERGENCY_TOKEN_EXPIRE_HOURS)
    issued: dict[uuid.UUID, tuple[str, datetime]] = {}
    for contact in contacts:
        raw_token = secrets.token_urlsafe(32)
        db.add(
            EmergencyAccessToken(
                emergency_alert_id=alert.id,
                trusted_contact_id=contact.id,
                token_hash=_hash_token(raw_token),
                expires_at=expires_at,
                access_count=0,
            )
        )
        issued[contact.id] = (raw_token, expires_at)
    db.flush()
    return issued


def issue_replacement_token(
    db: Session,
    alert: EmergencyAlert,
    contact: TrustedContact,
) -> str:
    """Issue a fresh access token for one contact, revoking older links.

    Retries reuse the existing delivery record (so no duplicate notification is
    created) but the raw token from the first attempt is intentionally never
    stored. Replacing the link keeps retried messages usable without persisting
    bearer secrets in the database.
    """
    now = datetime.now(UTC)
    db.execute(
        update(EmergencyAccessToken)
        .where(
            EmergencyAccessToken.emergency_alert_id == alert.id,
            EmergencyAccessToken.trusted_contact_id == contact.id,
            EmergencyAccessToken.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )
    raw_token = secrets.token_urlsafe(32)
    db.add(
        EmergencyAccessToken(
            emergency_alert_id=alert.id,
            trusted_contact_id=contact.id,
            token_hash=_hash_token(raw_token),
            expires_at=now + timedelta(hours=settings.EMERGENCY_TOKEN_EXPIRE_HOURS),
            access_count=0,
        )
    )
    db.flush()
    return raw_token


def emergency_link(raw_token: str) -> str:
    base = settings.EMERGENCY_PORTAL_BASE_URL.rstrip("/")
    return f"{base}/emergency/{raw_token}"


def read_access(db: Session, raw_token: str) -> EmergencyAccessRead:
    if not raw_token or len(raw_token) > 200:
        raise EmergencyAccessError("Invalid access token.")
    token = db.scalar(
        select(EmergencyAccessToken).where(
            EmergencyAccessToken.token_hash == _hash_token(raw_token)
        )
    )
    now = datetime.now(UTC)
    if token is None or token.revoked_at is not None or token.expires_at <= now:
        raise EmergencyAccessError("Access token is invalid, expired or revoked.")

    alert = db.get(EmergencyAlert, token.emergency_alert_id)
    if alert is None:
        raise EmergencyAccessError("Access token is invalid, expired or revoked.")
    user = db.get(User, alert.user_id)
    display_name = user.full_name if user is not None else "Safe Miles user"

    db.execute(
        update(EmergencyAccessToken)
        .where(EmergencyAccessToken.id == token.id)
        .values(access_count=EmergencyAccessToken.access_count + 1, last_accessed_at=now)
    )
    db.commit()

    recorded_at = alert.location_recorded_at
    is_stale = True
    note = "No authorized location was available when this alert was created."
    if alert.latitude is not None and alert.longitude is not None:
        if recorded_at is None:
            # The member supplied this location while raising the alert, so it
            # is current even though there is no separate trip-location row.
            is_stale = False
            note = "Location was supplied by the member when the alert was created."
        else:
            is_stale = (now - recorded_at) > timedelta(minutes=settings.SOS_LOCATION_STALE_MINUTES)
            note = (
                "This location is stale and must not be treated as live."
                if is_stale
                else "This was the latest authorized location when the alert was created."
            )
    return EmergencyAccessRead(
        alert_id=alert.id,
        alert_status=alert.status,
        display_name=display_name,
        latitude=alert.latitude,
        longitude=alert.longitude,
        location_recorded_at=recorded_at,
        location_accuracy=alert.location_accuracy,
        is_stale=is_stale,
        location_note=note,
        expires_at=token.expires_at,
    )


def revoke_alert_tokens(db: Session, alert_id: uuid.UUID) -> int:
    now = datetime.now(UTC)
    result = db.execute(
        update(EmergencyAccessToken)
        .where(
            EmergencyAccessToken.emergency_alert_id == alert_id,
            EmergencyAccessToken.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )
    db.commit()
    return result.rowcount or 0
