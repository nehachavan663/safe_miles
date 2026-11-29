from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import CurrentUser, MutationUser
from app.database.connection import get_db
from app.schemas.trip import TripRead
from app.services.trip_service import (
    InvalidTripStateError,
    TripForbiddenError,
    TripNotFoundError,
    complete_trip,
    get_trip,
    list_trips,
    start_trip,
)

router = APIRouter(prefix="/trips", tags=["trips"])

DbSession = Annotated[Session, Depends(get_db)]


def _trip_or_404(ride_id: UUID, user, db: Session) -> TripRead:
    try:
        return get_trip(db, ride_id, user)
    except TripNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found."
        ) from exc


@router.get("", response_model=list[TripRead], summary="List trips for the caller")
def list_trips_endpoint(current_user: CurrentUser, db: DbSession) -> list[TripRead]:
    return list_trips(db, current_user)


@router.get("/{ride_id}", response_model=TripRead, summary="Read a trip")
def get_trip_endpoint(
    ride_id: UUID, current_user: CurrentUser, db: DbSession
) -> TripRead:
    return _trip_or_404(ride_id, current_user, db)


def _transition(
    db: Session,
    current_user: MutationUser,
    ride_id: UUID,
    action: str,
) -> TripRead:
    try:
        if action == "start":
            return start_trip(db, ride_id, current_user)
        return complete_trip(db, ride_id, current_user)
    except TripNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found."
        ) from exc
    except TripForbiddenError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)
        ) from exc
    except InvalidTripStateError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=str(exc)
        ) from exc


@router.post("/{ride_id}/start", response_model=TripRead, summary="Start a trip")
def start_trip_endpoint(
    ride_id: UUID, current_user: MutationUser, db: DbSession
) -> TripRead:
    return _transition(db, current_user, ride_id, "start")


@router.post(
    "/{ride_id}/complete", response_model=TripRead, summary="Complete a trip"
)
def complete_trip_endpoint(
    ride_id: UUID, current_user: MutationUser, db: DbSession
) -> TripRead:
    return _transition(db, current_user, ride_id, "complete")
