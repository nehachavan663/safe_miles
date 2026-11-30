import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import CurrentUser, MutationUser
from app.database.connection import get_db
from app.schemas.safety import LatestTripLocationsRead, TripLocationCreate, TripLocationRead
from app.services.trip_location_service import (
    TripLocationForbiddenError,
    TripLocationStateError,
    create_location,
    get_latest_locations,
    list_locations,
)

router = APIRouter(prefix="/trips", tags=["trip-locations"])

DbSession = Annotated[Session, Depends(get_db)]


@router.get("/{ride_id}/locations", response_model=list[TripLocationRead])
def list_trip_locations(
    ride_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbSession,
    limit: int = Query(default=50, ge=1, le=200),
) -> list[TripLocationRead]:
    try:
        items = list_locations(db, current_user, ride_id, limit)
    except TripLocationForbiddenError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found."
        ) from exc
    return [TripLocationRead.model_validate(item) for item in items]


@router.get("/{ride_id}/locations/latest", response_model=LatestTripLocationsRead)
def get_latest_trip_locations(
    ride_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbSession,
) -> LatestTripLocationsRead:
    """Return the most recent location for each authorized participant.

    Only participants (driver + confirmed passengers) may access this endpoint.
    """
    try:
        result = get_latest_locations(db, current_user, ride_id)
    except TripLocationForbiddenError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found."
        ) from exc
    return result


@router.post(
    "/{ride_id}/locations",
    response_model=TripLocationRead,
    status_code=status.HTTP_201_CREATED,
)
def create_trip_location(
    ride_id: uuid.UUID,
    payload: TripLocationCreate,
    current_user: MutationUser,
    db: DbSession,
) -> TripLocationRead:
    try:
        location = create_location(db, current_user, ride_id, payload)
    except TripLocationForbiddenError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found."
        ) from exc
    except TripLocationStateError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=str(exc)
        ) from exc
    return TripLocationRead.model_validate(location)
