from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import CurrentUser, MutationUser
from app.database.connection import get_db
from app.schemas.safety import SafetyReportCreate, SafetyReportRead
from app.services.moderation_service import (
    ModerationNotFoundError,
    ModerationStateError,
    create_report,
    list_my_reports,
)

router = APIRouter(prefix="/safety-reports", tags=["safety-reports"])

DbSession = Annotated[Session, Depends(get_db)]


@router.post(
    "", response_model=SafetyReportRead, status_code=status.HTTP_201_CREATED
)
def create_safety_report(
    payload: SafetyReportCreate,
    current_user: MutationUser,
    db: DbSession,
) -> SafetyReportRead:
    try:
        report = create_report(db, current_user, payload)
    except ModerationNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Report target not found."
        ) from exc
    except ModerationStateError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    return SafetyReportRead.model_validate(report)


@router.get("/me", response_model=list[SafetyReportRead])
def list_my_safety_reports(
    current_user: CurrentUser,
    db: DbSession,
) -> list[SafetyReportRead]:
    items = list_my_reports(db, current_user)
    return [SafetyReportRead.model_validate(item) for item in items]
