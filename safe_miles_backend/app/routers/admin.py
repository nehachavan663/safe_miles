import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import AdminMutationUser, AdminUser
from app.database.connection import get_db
from app.models.enums import EmergencyAlertStatus
from app.schemas.safety import (
    AdminEmergencyAlertRead,
    AdminRetryResult,
    EmergencyAlertRead,
    EmergencyAlertResolution,
    SafetyReportRead,
    SafetyReportReview,
)
from app.services.emergency_service import (
    EmergencyAlertNotFoundError,
    admin_retry_alert_deliveries,
    list_alert_monitoring,
)
from app.services.moderation_service import (
    ModerationNotFoundError,
    ModerationStateError,
    list_alerts,
    list_reports,
    resolve_admin_alert,
    review_report,
)

router = APIRouter(prefix="/admin", tags=["admin"])

DbSession = Annotated[Session, Depends(get_db)]


@router.get("/safety-reports", response_model=list[SafetyReportRead])
def admin_list_safety_reports(
    admin_user: AdminUser,
    db: DbSession,
) -> list[SafetyReportRead]:
    items = list_reports(db)
    return [SafetyReportRead.model_validate(item) for item in items]


@router.post("/safety-reports/{report_id}/review", response_model=SafetyReportRead)
def admin_review_safety_report(
    report_id: uuid.UUID,
    payload: SafetyReportReview,
    admin_user: AdminMutationUser,
    db: DbSession,
) -> SafetyReportRead:
    try:
        report = review_report(db, report_id, payload)
    except ModerationNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Report not found."
        ) from exc
    except ModerationStateError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    return SafetyReportRead.model_validate(report)


@router.get("/emergency-alerts", response_model=list[EmergencyAlertRead])
def admin_list_emergency_alerts(
    admin_user: AdminUser,
    db: DbSession,
) -> list[EmergencyAlertRead]:
    items = list_alerts(db)
    return [EmergencyAlertRead.model_validate(item) for item in items]


@router.get(
    "/emergency-alerts/monitoring",
    response_model=list[AdminEmergencyAlertRead],
)
def admin_monitor_emergency_alerts(
    admin_user: AdminUser,
    db: DbSession,
) -> list[AdminEmergencyAlertRead]:
    return list_alert_monitoring(db)


@router.post(
    "/emergency-alerts/{alert_id}/retry",
    response_model=AdminRetryResult,
)
def admin_retry_emergency_alert_deliveries(
    alert_id: uuid.UUID,
    admin_user: AdminMutationUser,
    db: DbSession,
) -> AdminRetryResult:
    try:
        return admin_retry_alert_deliveries(db, alert_id)
    except EmergencyAlertNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found."
        ) from exc


@router.post("/emergency-alerts/{alert_id}/resolve", response_model=EmergencyAlertRead)
def admin_resolve_emergency_alert(
    alert_id: uuid.UUID,
    payload: EmergencyAlertResolution,
    admin_user: AdminMutationUser,
    db: DbSession,
) -> EmergencyAlertRead:
    try:
        alert = resolve_admin_alert(db, alert_id, EmergencyAlertStatus(payload.status))
    except ModerationNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found."
        ) from exc
    except ModerationStateError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    return EmergencyAlertRead.model_validate(alert)
