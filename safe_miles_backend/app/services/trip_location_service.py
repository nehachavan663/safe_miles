import uuid
from decimal import Decimal

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models.booking import Booking
from app.models.enums import BookingStatus, RideStatus
from app.models.ride import Ride
from app.models.trip_location import TripLocation
from app.models.user import User
from app.models.user_preference import UserPreference
from app.schemas.safety import LatestTripLocationsRead, TripLocationCreate
from app.services.preference_service import trip_location_sharing_allowed
from app.services.trip_service import _is_participant


class TripLocationForbiddenError(Exception):
    pass


class TripLocationStateError(Exception):
    pass


def _ride_for_participant(db: Session, user: User, ride_id: uuid.UUID) -> Ride:
    ride = db.get(Ride, ride_id)
    if ride is None or not _is_participant(db, ride, user):
        raise TripLocationForbiddenError
    return ride


def create_location(
    db: Session,
    user: User,
    ride_id: uuid.UUID,
    payload: TripLocationCreate,
) -> TripLocation:
    ride = _ride_for_participant(db, user, ride_id)
    if ride.status != RideStatus.IN_PROGRESS:
        raise TripLocationStateError(
            "Live location can only be shared while the trip is in progress."
        )
    if not trip_location_sharing_allowed(db, user.id):
        raise TripLocationStateError(
            "Live location sharing is turned off in Settings."
        )
    location = TripLocation(
        ride_id=ride.id,
        user_id=user.id,
        latitude=Decimal(str(payload.latitude)),
        longitude=Decimal(str(payload.longitude)),
        accuracy=(
            Decimal(str(payload.accuracy)) if payload.accuracy is not None else None
        ),
    )
    db.add(location)
    db.commit()
    db.refresh(location)
    return location


def list_locations(db: Session, user: User, ride_id: uuid.UUID, limit: int) -> list[TripLocation]:
    _ride_for_participant(db, user, ride_id)
    sharing_disabled = select(UserPreference.user_id).where(
        UserPreference.allow_trip_location_sharing.is_(False)
    )
    query = (
        select(TripLocation)
        .where(
            TripLocation.ride_id == ride_id,
            or_(
                TripLocation.user_id.is_(None),
                ~TripLocation.user_id.in_(sharing_disabled),
            ),
        )
        .order_by(TripLocation.recorded_at.desc(), TripLocation.id.desc())
        .limit(limit)
    )
    return list(db.scalars(query).all())


def get_latest_locations(db: Session, user: User, ride_id: uuid.UUID) -> LatestTripLocationsRead:
    """Return the latest location for each participant in an ongoing trip.

    Privacy rules:
    - Only authorized trip participants (driver + confirmed passengers) may call this.
    - Only the most recent location per participant is returned — no history.
    - Participants who have not yet shared a location appear in pending_user_ids.
    """
    ride = db.get(Ride, ride_id)
    if ride is None or not _is_participant(db, ride, user):
        raise TripLocationForbiddenError

    # Collect all authorized participant user IDs
    participant_ids: list[uuid.UUID] = [ride.driver_id]
    passenger_ids = list(
        db.scalars(
            select(Booking.passenger_id).where(
                Booking.ride_id == ride_id,
                Booking.status.in_([BookingStatus.CONFIRMED, BookingStatus.COMPLETED]),
            )
        ).all()
    )
    participant_ids.extend(passenger_ids)

    sharing_disabled = set(
        db.scalars(
            select(UserPreference.user_id).where(
                UserPreference.user_id.in_(participant_ids),
                UserPreference.allow_trip_location_sharing.is_(False),
            )
        ).all()
    )

    # For each participant, fetch their latest location record
    latest_locations: list[TripLocation] = []
    participants_with_location: set[uuid.UUID] = set()

    for uid in participant_ids:
        if uid in sharing_disabled:
            continue
        loc = db.scalar(
            select(TripLocation)
            .where(
                TripLocation.ride_id == ride_id,
                TripLocation.user_id == uid,
            )
            .order_by(TripLocation.recorded_at.desc(), TripLocation.id.desc())
            .limit(1)
        )
        if loc is not None:
            latest_locations.append(loc)
            participants_with_location.add(uid)

    pending = [
        uid
        for uid in participant_ids
        if uid not in participants_with_location and uid not in sharing_disabled
    ]
    return LatestTripLocationsRead(
        locations=latest_locations,
        pending_user_ids=pending,
    )
