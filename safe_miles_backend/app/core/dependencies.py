import uuid
from typing import Annotated

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import decode_access_token, tokens_match
from app.database.connection import get_db
from app.models.enums import UserRole
from app.models.user import User
from app.services.matching_service import is_women_only_eligible

UNAUTHORIZED_HEADERS = {"WWW-Authenticate": "Bearer"}
WOMEN_ONLY_PLATFORM_MESSAGE = (
    "Sorry, Safe Miles is currently available only to women."
)


def _extract_access_token(request: Request) -> str | None:
    authorization = request.headers.get("Authorization", "")
    if authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
        if token:
            return token

    return request.cookies.get(settings.AUTH_COOKIE_NAME)


def get_current_user(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
) -> User:
    """Resolve the authenticated user from the cookie or bearer token."""
    token = _extract_access_token(request)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers=UNAUTHORIZED_HEADERS,
        )

    payload = decode_access_token(token)
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers=UNAUTHORIZED_HEADERS,
        )

    try:
        user_id = uuid.UUID(str(payload["sub"]))
    except (KeyError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers=UNAUTHORIZED_HEADERS,
        ) from exc

    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers=UNAUTHORIZED_HEADERS,
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is inactive.",
        )

    return user


def require_csrf(request: Request) -> None:
    """Enforce double-submit CSRF protection for cookie-authenticated calls.

    Bearer-token clients are not vulnerable to CSRF because the credential is
    never attached automatically by the browser.
    """
    authorization = request.headers.get("Authorization", "")
    if authorization.lower().startswith("bearer "):
        return

    cookie_token = request.cookies.get(settings.CSRF_COOKIE_NAME)
    header_token = request.headers.get(settings.CSRF_HEADER_NAME)

    if not cookie_token or not header_token:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Missing CSRF token.",
        )

    if not tokens_match(cookie_token, header_token):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid CSRF token.",
        )


def get_current_user_for_mutation(
    request: Request,
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Authenticate first, then enforce CSRF for state-changing requests."""
    require_csrf(request)
    return current_user


def require_admin(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Allow access only to users with the admin role."""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access is required.",
        )
    return current_user


def require_admin_for_mutation(
    current_user: Annotated[User, Depends(get_current_user_for_mutation)],
) -> User:
    """Admin-only mutation: authenticate, enforce CSRF, then check the role."""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access is required.",
        )
    return current_user


def require_women_only_platform_access(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Allow admins and women-only eligible users into protected features."""
    if current_user.role == UserRole.ADMIN:
        return current_user
    if not is_women_only_eligible(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=WOMEN_ONLY_PLATFORM_MESSAGE,
        )
    return current_user


CurrentUser = Annotated[User, Depends(get_current_user)]
MutationUser = Annotated[User, Depends(get_current_user_for_mutation)]
AdminUser = Annotated[User, Depends(require_admin)]
AdminMutationUser = Annotated[User, Depends(require_admin_for_mutation)]
