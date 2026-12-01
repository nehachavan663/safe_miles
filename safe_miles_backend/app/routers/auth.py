from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import (
    UNAUTHORIZED_HEADERS,
    WOMEN_ONLY_PLATFORM_MESSAGE,
    CurrentUser,
    require_csrf,
)
from app.core.security import create_access_token, create_csrf_token
from app.database.connection import get_db
from app.schemas.user import (
    CsrfTokenResponse,
    MessageResponse,
    UserLogin,
    UserRead,
    UserRegister,
)
from app.services.auth_service import (
    EmailAlreadyExistsError,
    InactiveAccountError,
    InvalidCredentialsError,
    UsernameAlreadyExistsError,
    authenticate_user,
    register_user,
)

router = APIRouter(prefix="/auth", tags=["authentication"])

DbSession = Annotated[Session, Depends(get_db)]


def _set_auth_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=settings.AUTH_COOKIE_NAME,
        value=token,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        path="/",
        domain=settings.COOKIE_DOMAIN,
    )


def _set_csrf_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=settings.CSRF_COOKIE_NAME,
        value=token,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        httponly=False,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        path="/",
        domain=settings.COOKIE_DOMAIN,
    )


def _clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(
        key=settings.AUTH_COOKIE_NAME,
        path="/",
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        httponly=True,
        domain=settings.COOKIE_DOMAIN,
    )
    response.delete_cookie(
        key=settings.CSRF_COOKIE_NAME,
        path="/",
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        domain=settings.COOKIE_DOMAIN,
    )


@router.get(
    "/csrf",
    response_model=CsrfTokenResponse,
    summary="Issue a CSRF token cookie for state-changing requests",
)
def issue_csrf_token(response: Response) -> CsrfTokenResponse:
    token = create_csrf_token()
    _set_csrf_cookie(response, token)
    return CsrfTokenResponse(csrf_token=token)


@router.post(
    "/register",
    response_model=UserRead,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_csrf)],
    summary="Create a new Safe Miles account",
)
def register(payload: UserRegister, db: DbSession) -> UserRead:
    if payload.gender != "woman":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=WOMEN_ONLY_PLATFORM_MESSAGE,
        )

    try:
        user = register_user(db, payload)
    except EmailAlreadyExistsError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        ) from exc
    except UsernameAlreadyExistsError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This username is already taken.",
        ) from exc

    return UserRead.model_validate(user)


@router.post(
    "/login",
    response_model=UserRead,
    dependencies=[Depends(require_csrf)],
    summary="Authenticate and start a cookie-based session",
)
def login(
    payload: UserLogin,
    response: Response,
    db: DbSession,
) -> UserRead:
    try:
        user = authenticate_user(db, payload.email, payload.password)
    except InvalidCredentialsError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers=UNAUTHORIZED_HEADERS,
        ) from exc
    except InactiveAccountError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is inactive.",
        ) from exc

    token = create_access_token(
        subject=str(user.id),
        expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
    )
    _set_auth_cookie(response, token)
    return UserRead.model_validate(user)


@router.post(
    "/logout",
    response_model=MessageResponse,
    dependencies=[Depends(require_csrf)],
    summary="Clear the authenticated session",
)
def logout(response: Response) -> MessageResponse:
    _clear_auth_cookies(response)
    return MessageResponse(message="You have been signed out.")


@router.get(
    "/me",
    response_model=UserRead,
    summary="Return the currently authenticated user",
)
def read_current_user(current_user: CurrentUser) -> UserRead:
    return UserRead.model_validate(current_user)
