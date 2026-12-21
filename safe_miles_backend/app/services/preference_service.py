import uuid

from sqlalchemy.orm import Session

from app.models.user import User
from app.models.user_preference import UserPreference
from app.schemas.preferences import UserPreferencesUpdate

BOOKING_NOTIFICATION_PREFIXES = ("booking_", "join_request_")
RIDE_NOTIFICATION_TYPES = {"ride_cancelled"}
TRIP_NOTIFICATION_PREFIXES = ("trip_",)


class NotificationCategory:
    BOOKING = "booking"
    RIDE = "ride"
    TRIP = "trip"
    SAFETY = "safety"


def _default_preferences(user_id: uuid.UUID) -> UserPreference:
    return UserPreference(
        user_id=user_id,
        booking_notifications=True,
        ride_notifications=True,
        trip_notifications=True,
        allow_trip_location_sharing=True,
    )


def get_preferences(db: Session, user: User) -> UserPreference:
    preferences = db.get(UserPreference, user.id)
    return preferences or _default_preferences(user.id)


def update_preferences(
    db: Session,
    user: User,
    payload: UserPreferencesUpdate,
) -> UserPreference:
    preferences = db.get(UserPreference, user.id)
    if preferences is None:
        preferences = _default_preferences(user.id)
        db.add(preferences)

    for field in payload.model_fields_set:
        value = getattr(payload, field)
        if value is not None:
            setattr(preferences, field, value)

    db.commit()
    db.refresh(preferences)
    return preferences


def notification_category(notification_type: str) -> str:
    if notification_type.startswith(BOOKING_NOTIFICATION_PREFIXES):
        return NotificationCategory.BOOKING
    if notification_type in RIDE_NOTIFICATION_TYPES:
        return NotificationCategory.RIDE
    if notification_type.startswith(TRIP_NOTIFICATION_PREFIXES):
        return NotificationCategory.TRIP
    return NotificationCategory.SAFETY


def notification_allowed(db: Session, user_id: uuid.UUID, notification_type: str) -> bool:
    """Return whether an in-app notification should be created for the user.

    Emergency and safety notifications are always allowed. A user with no stored
    preferences receives all notification categories.
    """
    category = notification_category(notification_type)
    if category == NotificationCategory.SAFETY:
        return True

    preferences = db.get(UserPreference, user_id)
    if preferences is None:
        return True

    if category == NotificationCategory.BOOKING:
        return preferences.booking_notifications
    if category == NotificationCategory.RIDE:
        return preferences.ride_notifications
    return preferences.trip_notifications


def trip_location_sharing_allowed(db: Session, user_id: uuid.UUID) -> bool:
    preferences = db.get(UserPreference, user_id)
    return preferences is None or preferences.allow_trip_location_sharing
