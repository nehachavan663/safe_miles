from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import CurrentUser, MutationUser
from app.database.connection import get_db
from app.schemas.safety import RatingCreate, RatingRead
from app.services.rating_service import (
    DuplicateRatingError,
    RatingForbiddenError,
    RatingStateError,
    create_rating,
    list_received,
    list_written,
)

router = APIRouter(prefix="/ratings", tags=["ratings"])

DbSession = Annotated[Session, Depends(get_db)]


@router.post("", response_model=RatingRead, status_code=status.HTTP_201_CREATED)
def create_rating_endpoint(
    payload: RatingCreate,
    current_user: MutationUser,
    db: DbSession,
) -> RatingRead:
    try:
        review = create_rating(db, current_user, payload)
    except (RatingForbiddenError, RatingStateError) as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You cannot submit this rating.",
        ) from exc
    except DuplicateRatingError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already rated this person for this trip.",
        ) from exc
    return RatingRead.model_validate(review)


@router.get("/me/written", response_model=list[RatingRead])
def list_written_ratings(
    current_user: CurrentUser,
    db: DbSession,
) -> list[RatingRead]:
    items = list_written(db, current_user)
    return [RatingRead.model_validate(item) for item in items]


@router.get("/me/received", response_model=list[RatingRead])
def list_received_ratings(
    current_user: CurrentUser,
    db: DbSession,
) -> list[RatingRead]:
    items = list_received(db, current_user)
    return [RatingRead.model_validate(item) for item in items]
