import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import CurrentUser, MutationUser
from app.database.connection import get_db
from app.schemas.booking import (
    BookingRead,
    JoinRequestCreate,
    JoinRequestRead,
)
from app.services.booking_service import (
    BookingConflictError,
    DuplicateJoinRequestError,
    InsufficientSeatsError,
    InvalidRequestStateError,
    InvalidRideStateError,
    InvalidSeatRequestError,
    RequestNotFoundError,
    RideForbiddenError,
    RideNotFoundError,
    cancel_request,
    create_join_request,
    decide_request,
    list_bookings,
    list_incoming_requests,
    list_outgoing_requests,
)
from app.services.matching_service import WomenOnlyEligibilityError

router = APIRouter(prefix="/rides", tags=["bookings"])

DbSession = Annotated[Session, Depends(get_db)]


@router.post(
    "/join-requests",
    response_model=JoinRequestRead,
    status_code=status.HTTP_201_CREATED,
    summary="Request to join a ride",
)
def create_join_request_endpoint(
    payload: JoinRequestCreate,
    current_user: MutationUser,
    db: DbSession,
) -> JoinRequestRead:
    try:
        request = create_join_request(db, current_user, payload)
    except RideNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Ride not found."
        ) from exc
    except RideForbiddenError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except WomenOnlyEligibilityError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Your profile does not meet women-only ride eligibility. "
                "Update your profile before requesting a women-only ride."
            ),
        ) from exc
    except InvalidRideStateError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=str(exc)
        ) from exc
    except InvalidSeatRequestError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)
        ) from exc
    except DuplicateJoinRequestError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have an active request for this ride.",
        ) from exc
    except BookingConflictError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=str(exc)
        ) from exc
    return JoinRequestRead.model_validate(request)


@router.get(
    "/join-requests/incoming",
    response_model=list[JoinRequestRead],
    summary="List join requests for rides published by the caller",
)
def incoming_requests_endpoint(
    current_user: CurrentUser,
    db: DbSession,
) -> list[JoinRequestRead]:
    requests = list_incoming_requests(db, current_user)
    return [JoinRequestRead.model_validate(item) for item in requests]


@router.get(
    "/join-requests/outgoing",
    response_model=list[JoinRequestRead],
    summary="List join requests submitted by the caller",
)
def outgoing_requests_endpoint(
    current_user: CurrentUser,
    db: DbSession,
) -> list[JoinRequestRead]:
    requests = list_outgoing_requests(db, current_user)
    return [JoinRequestRead.model_validate(item) for item in requests]


@router.get(
    "/bookings/mine",
    response_model=list[BookingRead],
    summary="List bookings involving the caller",
)
def list_bookings_endpoint(
    current_user: CurrentUser,
    db: DbSession,
) -> list[BookingRead]:
    bookings = list_bookings(db, current_user)
    return [BookingRead.model_validate(item) for item in bookings]


def _decide(
    db: Session,
    current_user: MutationUser,
    request_id: uuid.UUID,
    approve: bool,
) -> JoinRequestRead:
    try:
        request = decide_request(db, current_user, request_id, approve)
    except RequestNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Request not found."
        ) from exc
    except RideForbiddenError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)
        ) from exc
    except WomenOnlyEligibilityError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="The passenger does not meet women-only ride eligibility.",
        ) from exc
    except (InvalidRideStateError, InvalidRequestStateError, InsufficientSeatsError) as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=str(exc)
        ) from exc
    return JoinRequestRead.model_validate(request)


@router.post(
    "/join-requests/{request_id}/approve",
    response_model=JoinRequestRead,
    summary="Approve a join request and create a booking",
)
def approve_request_endpoint(
    request_id: uuid.UUID,
    current_user: MutationUser,
    db: DbSession,
) -> JoinRequestRead:
    return _decide(db, current_user, request_id, True)


@router.post(
    "/join-requests/{request_id}/reject",
    response_model=JoinRequestRead,
    summary="Reject a join request",
)
def reject_request_endpoint(
    request_id: uuid.UUID,
    current_user: MutationUser,
    db: DbSession,
) -> JoinRequestRead:
    return _decide(db, current_user, request_id, False)


@router.post(
    "/join-requests/{request_id}/cancel",
    response_model=JoinRequestRead,
    summary="Cancel the caller's join request",
)
def cancel_request_endpoint(
    request_id: uuid.UUID,
    current_user: MutationUser,
    db: DbSession,
) -> JoinRequestRead:
    try:
        request = cancel_request(db, current_user, request_id)
    except RequestNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Request not found."
        ) from exc
    except RideForbiddenError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)
        ) from exc
    except (InvalidRequestStateError, InvalidRideStateError) as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=str(exc)
        ) from exc
    return JoinRequestRead.model_validate(request)
