from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.schemas.health import DatabaseHealthResponse, HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    """Liveness probe for the API process."""
    return HealthResponse(status="ok")


@router.get(
    "/health/database",
    response_model=DatabaseHealthResponse,
    responses={503: {"description": "Database unavailable"}},
)
def database_health_check(
    db: Session = Depends(get_db),
) -> DatabaseHealthResponse:
    """Readiness probe that verifies a live PostgreSQL connection."""
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database unavailable",
        ) from exc
    return DatabaseHealthResponse(status="ok", database="connected")
