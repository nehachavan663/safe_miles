from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import CurrentUser, MutationUser
from app.database.connection import get_db
from app.schemas.user import UserRead, UserUpdate
from app.services.auth_service import (
    AuthServiceError,
    PhoneAlreadyExistsError,
    ProfileEligibilityConflictError,
    UsernameAlreadyExistsError,
    update_user_profile,
)

router = APIRouter(prefix="/users", tags=["users"])

DbSession = Annotated[Session, Depends(get_db)]


@router.get(
    "/me",
    response_model=UserRead,
    summary="Retrieve the authenticated user's profile",
)
def get_my_profile(current_user: CurrentUser) -> UserRead:
    return UserRead.model_validate(current_user)


@router.put(
    "/me",
    response_model=UserRead,
    summary="Update the authenticated user's editable profile",
)
def update_my_profile(
    payload: UserUpdate,
    current_user: MutationUser,
    db: DbSession,
) -> UserRead:
    try:
        user = update_user_profile(db, current_user, payload)
    except UsernameAlreadyExistsError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This username is already taken.",
        ) from exc
    except PhoneAlreadyExistsError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This phone number is already in use.",
        ) from exc
    except ProfileEligibilityConflictError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=str(exc)
        ) from exc
    except AuthServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unable to update profile.",
        ) from exc

    return UserRead.model_validate(user)
