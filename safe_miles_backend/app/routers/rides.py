import uuid
from datetime import date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.dependencies import CurrentUser, MutationUser
from app.database.connection import get_db
from app.schemas.matching import RideMatchRequest, RideMatchesResponse
from app.schemas.ride import RideCreate, RideList, RideRead, RideUpdate
from app.services.matching_service import (
    WomenOnlyEligibilityError,
    match_rides,
)
from app.services.ride_service import (
    InvalidRideSearchError,
    InvalidRideStateError,
    RideForbiddenError,
    RideNotFoundError,
    RideProtectedError,
    cancel_ride,
    create_ride,
    delete_ride,
    get_ride,
    hide_ride_from_owner,
    list_driver_rides,
    list_rides_page,
    update_ride,
)

router = APIRouter(prefix="/rides", tags=["rides"])

DbSession = Annotated[Session, Depends(get_db)]


@router.post(
    "",
    response_model=RideRead,
    status_code=status.HTTP_201_CREATED,
    summary="Offer a ride",
)
def create_ride_endpoint(
    payload: RideCreate,
    current_user: MutationUser,
    db: DbSession,
) -> RideRead:
    try:
        ride = create_ride(db, current_user, payload)
    except WomenOnlyEligibilityError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Your profile does not meet women-only ride eligibility. "
                "Update your profile before offering a women-only ride."
            ),
        ) from exc
    return RideRead.model_validate(ride)


def _build_ride_list(
    db: Session,
    current_user,
    *,
    exclude_current_user: bool,
    origin: str | None,
    destination: str | None,
    departure_date: date | None,
    departure_after: datetime | None,
    departure_before: datetime | None,
    women_only: bool | None,
    min_available_seats: int,
    pickup_latitude: float | None,
    pickup_longitude: float | None,
    destination_latitude: float | None,
    destination_longitude: float | None,
    pickup_radius_km: float | None,
    destination_radius_km: float | None,
    limit: int,
    offset: int,
) -> RideList:
    try:
        items, total = list_rides_page(
            db,
            exclude_driver_id=current_user.id if exclude_current_user else None,
            origin=origin,
            destination=destination,
            departure_date=departure_date,
            departure_after=departure_after,
            departure_before=departure_before,
            women_only=women_only,
            min_available_seats=min_available_seats,
            viewer=current_user,
            pickup_latitude=pickup_latitude,
            pickup_longitude=pickup_longitude,
            destination_latitude=destination_latitude,
            destination_longitude=destination_longitude,
            pickup_radius_km=pickup_radius_km,
            destination_radius_km=destination_radius_km,
            limit=limit,
            offset=offset,
        )
    except InvalidRideSearchError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    return RideList(
        items=[RideRead.model_validate(item) for item in items],
        total=total,
    )


@router.get(
    "",
    response_model=RideList,
    summary="Find upcoming scheduled rides from other accounts",
)
def list_rides_endpoint(
    current_user: CurrentUser,
    db: DbSession,
    origin: Annotated[str | None, Query(max_length=255)] = None,
    destination: Annotated[str | None, Query(max_length=255)] = None,
    departure_date: Annotated[date | None, Query()] = None,
    departure_after: Annotated[datetime | None, Query()] = None,
    departure_before: Annotated[datetime | None, Query()] = None,
    women_only: Annotated[bool | None, Query()] = None,
    min_available_seats: Annotated[int, Query(ge=1, le=8)] = 1,
    pickup_latitude: Annotated[float | None, Query(ge=-90, le=90)] = None,
    pickup_longitude: Annotated[float | None, Query(ge=-180, le=180)] = None,
    destination_latitude: Annotated[float | None, Query(ge=-90, le=90)] = None,
    destination_longitude: Annotated[
        float | None, Query(ge=-180, le=180)
    ] = None,
    pickup_radius_km: Annotated[float | None, Query(ge=0.1, le=100)] = None,
    destination_radius_km: Annotated[
        float | None, Query(ge=0.1, le=100)
    ] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> RideList:
    return _build_ride_list(
        db,
        current_user,
        exclude_current_user=True,
        origin=origin,
        destination=destination,
        departure_date=departure_date,
        departure_after=departure_after,
        departure_before=departure_before,
        women_only=women_only,
        min_available_seats=min_available_seats,
        pickup_latitude=pickup_latitude,
        pickup_longitude=pickup_longitude,
        destination_latitude=destination_latitude,
        destination_longitude=destination_longitude,
        pickup_radius_km=pickup_radius_km,
        destination_radius_km=destination_radius_km,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/mine",
    response_model=RideList,
    summary="List rides offered by the caller",
)
def list_my_rides_endpoint(
    current_user: CurrentUser,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> RideList:
    items = list_driver_rides(db, current_user.id, limit=limit)
    return RideList(
        items=[RideRead.model_validate(item) for item in items],
        total=len(items),
    )


@router.get(
    "/all",
    response_model=RideList,
    summary="List eligible rides offered by all users",
)
def list_all_rides_endpoint(
    current_user: CurrentUser,
    db: DbSession,
    origin: Annotated[str | None, Query(max_length=255)] = None,
    destination: Annotated[str | None, Query(max_length=255)] = None,
    departure_date: Annotated[date | None, Query()] = None,
    departure_after: Annotated[datetime | None, Query()] = None,
    departure_before: Annotated[datetime | None, Query()] = None,
    women_only: Annotated[bool | None, Query()] = None,
    min_available_seats: Annotated[int, Query(ge=1, le=8)] = 1,
    pickup_latitude: Annotated[float | None, Query(ge=-90, le=90)] = None,
    pickup_longitude: Annotated[float | None, Query(ge=-180, le=180)] = None,
    destination_latitude: Annotated[float | None, Query(ge=-90, le=90)] = None,
    destination_longitude: Annotated[
        float | None, Query(ge=-180, le=180)
    ] = None,
    pickup_radius_km: Annotated[float | None, Query(ge=0.1, le=100)] = None,
    destination_radius_km: Annotated[
        float | None, Query(ge=0.1, le=100)
    ] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> RideList:
    return _build_ride_list(
        db,
        current_user,
        exclude_current_user=False,
        origin=origin,
        destination=destination,
        departure_date=departure_date,
        departure_after=departure_after,
        departure_before=departure_before,
        women_only=women_only,
        min_available_seats=min_available_seats,
        pickup_latitude=pickup_latitude,
        pickup_longitude=pickup_longitude,
        destination_latitude=destination_latitude,
        destination_longitude=destination_longitude,
        pickup_radius_km=pickup_radius_km,
        destination_radius_km=destination_radius_km,
        limit=limit,
        offset=offset,
    )


@router.post(
    "/matches",
    response_model=RideMatchesResponse,
    summary="Find compatible rides ranked by compatibility",
)
def find_ride_matches_endpoint(
    payload: RideMatchRequest,
    current_user: CurrentUser,
    db: DbSession,
) -> RideMatchesResponse:
    try:
        return match_rides(db, current_user, payload)
    except WomenOnlyEligibilityError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Your profile does not meet women-only ride eligibility. "
                "Update your profile or search without a women-only preference."
            ),
        ) from exc
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Matching is temporarily unavailable. Please try again.",
        ) from exc


@router.get(
    "/{ride_id}",
    response_model=RideRead,
    summary="Read a ride",
)
def get_ride_endpoint(
    ride_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbSession,
) -> RideRead:
    try:
        ride = get_ride(db, ride_id, viewer=current_user)
    except RideNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Ride not found."
        ) from exc
    return RideRead.model_validate(ride)


@router.patch(
    "/{ride_id}",
    response_model=RideRead,
    summary="Update a scheduled ride",
)
def update_ride_endpoint(
    ride_id: uuid.UUID,
    payload: RideUpdate,
    current_user: MutationUser,
    db: DbSession,
) -> RideRead:
    try:
        ride = get_ride(db, ride_id)
        updated = update_ride(db, ride, current_user, payload)
    except RideNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Ride not found."
        ) from exc
    except RideForbiddenError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the driver who offered this ride can update it.",
        ) from exc
    except InvalidRideStateError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=str(exc)
        ) from exc
    except WomenOnlyEligibilityError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Your profile does not meet women-only ride eligibility. "
                "Update your profile before offering a women-only ride."
            ),
        ) from exc
    return RideRead.model_validate(updated)


@router.post(
    "/{ride_id}/cancel",
    response_model=RideRead,
    summary="Cancel a scheduled ride",
)
def cancel_ride_endpoint(
    ride_id: uuid.UUID,
    current_user: MutationUser,
    db: DbSession,
) -> RideRead:
    try:
        ride = get_ride(db, ride_id)
        cancelled = cancel_ride(db, ride, current_user)
    except RideNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Ride not found."
        ) from exc
    except RideForbiddenError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the driver who offered this ride can cancel it.",
        ) from exc
    except RideProtectedError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "This ride has confirmed bookings or approved requests. "
                "Resolve them before cancelling or deleting the ride."
            ),
        ) from exc
    except InvalidRideStateError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only scheduled rides can be cancelled.",
        ) from exc
    return RideRead.model_validate(cancelled)


@router.post(
    "/{ride_id}/hide",
    response_model=RideRead,
    summary="Remove a cancelled ride from the owner's history",
)
def hide_ride_endpoint(
    ride_id: uuid.UUID,
    current_user: MutationUser,
    db: DbSession,
) -> RideRead:
    try:
        ride = get_ride(db, ride_id)
        hidden = hide_ride_from_owner(db, ride, current_user)
    except RideNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Ride not found."
        ) from exc
    except RideForbiddenError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the driver who offered this ride can remove it from history.",
        ) from exc
    except InvalidRideStateError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only cancelled rides can be removed from history.",
        ) from exc
    return RideRead.model_validate(hidden)


@router.delete(
    "/{ride_id}",
    response_model=RideRead,
    summary="Remove a scheduled ride from active listings",
)
def delete_ride_endpoint(
    ride_id: uuid.UUID,
    current_user: MutationUser,
    db: DbSession,
) -> RideRead:
    try:
        ride = get_ride(db, ride_id)
        deleted = delete_ride(db, ride, current_user)
    except RideNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Ride not found."
        ) from exc
    except RideForbiddenError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the driver who offered this ride can delete it.",
        ) from exc
    except RideProtectedError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "This ride has confirmed bookings or approved requests. "
                "Resolve them before cancelling or deleting the ride."
            ),
        ) from exc
    except InvalidRideStateError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only scheduled rides can be deleted.",
        ) from exc
    return RideRead.model_validate(deleted)
