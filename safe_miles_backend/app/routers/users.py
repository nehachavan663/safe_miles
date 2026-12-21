from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import CurrentUser, MutationUser
from app.database.connection import get_db
from app.schemas.user import (
    EmailChangeRequest,
    MessageResponse,
    PasswordChangeRequest,
    UserRead,
    UserUpdate,
)
from app.services.auth_service import (
    AuthServiceError,
    EmailAlreadyExistsError,
    InvalidCurrentPasswordError,
    PasswordUnchangedError,
    PhoneAlreadyExistsError,
    UsernameAlreadyExistsError,
    change_email,
    change_password,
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
    except AuthServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unable to update profile.",
        ) from exc

    return UserRead.model_validate(user)


@router.put(
    "/me/email",
    response_model=UserRead,
    summary="Change the authenticated user's email address",
)
def change_my_email(
    payload: EmailChangeRequest,
    current_user: MutationUser,
    db: DbSession,
) -> UserRead:
    try:
        user = change_email(
            db,
            current_user,
            payload.new_email,
            payload.current_password,
        )
    except EmailAlreadyExistsError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        ) from exc
    except InvalidCurrentPasswordError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        ) from exc
    except AuthServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unable to update email.",
        ) from exc
    return UserRead.model_validate(user)


@router.put(
    "/me/password",
    response_model=MessageResponse,
    summary="Change the authenticated user's password",
)
def change_my_password(
    payload: PasswordChangeRequest,
    current_user: MutationUser,
    db: DbSession,
) -> MessageResponse:
    try:
        change_password(
            db,
            current_user,
            payload.current_password,
            payload.new_password,
        )
    except InvalidCurrentPasswordError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        ) from exc
    except PasswordUnchangedError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Choose a password different from your current password.",
        ) from exc
    except AuthServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unable to update password.",
        ) from exc
    return MessageResponse(message="Your password has been changed.")
