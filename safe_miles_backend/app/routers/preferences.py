from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.dependencies import CurrentUser, MutationUser
from app.database.connection import get_db
from app.schemas.preferences import UserPreferencesRead, UserPreferencesUpdate
from app.services.preference_service import get_preferences, update_preferences

router = APIRouter(prefix="/settings", tags=["settings"])

DbSession = Annotated[Session, Depends(get_db)]


@router.get(
    "/preferences",
    response_model=UserPreferencesRead,
    summary="Read the caller's notification and privacy preferences",
)
def read_preferences(
    current_user: CurrentUser,
    db: DbSession,
) -> UserPreferencesRead:
    preferences = get_preferences(db, current_user)
    return UserPreferencesRead.model_validate(preferences)


@router.put(
    "/preferences",
    response_model=UserPreferencesRead,
    summary="Update the caller's notification and privacy preferences",
)
def update_preferences_endpoint(
    payload: UserPreferencesUpdate,
    current_user: MutationUser,
    db: DbSession,
) -> UserPreferencesRead:
    preferences = update_preferences(db, current_user, payload)
    return UserPreferencesRead.model_validate(preferences)
