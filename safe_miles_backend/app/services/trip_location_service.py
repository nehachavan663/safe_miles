import uuid
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.enums import RideStatus
from app.models.ride import Ride
from app.models.trip_location import TripLocation
from app.models.user import User
from app.schemas.safety import TripLocationCreate
from app.services.trip_service import _is_participant


class TripLocationForbiddenError(Exception):
    pass


class TripLocationStateError(Exception):
    pass


def _ride_for_participant(
    db: Session, user: User, ride_id: uuid.UUID
) -> Ride:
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
    location = TripLocation(
        ride_id=ride.id,
        user_id=user.id,
        latitude=Decimal(payload.latitude),
        longitude=Decimal(payload.longitude),
    )
    db.add(location)
    db.commit()
    db.refresh(location)
    return location


def list_locations(
    db: Session, user: User, ride_id: uuid.UUID, limit: int
) -> list[TripLocation]:
    _ride_for_participant(db, user, ride_id)
    query = (
        select(TripLocation)
        .where(TripLocation.ride_id == ride_id)
        .order_by(TripLocation.recorded_at.desc(), TripLocation.id.desc())
        .limit(limit)
    )
    return list(db.scalars(query).all())
