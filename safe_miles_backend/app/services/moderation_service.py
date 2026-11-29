import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.emergency_alert import EmergencyAlert
from app.models.enums import EmergencyAlertStatus, SafetyReportStatus
from app.models.ride import Ride
from app.models.safety_report import SafetyReport
from app.models.user import User
from app.schemas.safety import SafetyReportCreate, SafetyReportReview
from app.services.trip_service import _is_participant


class ModerationNotFoundError(Exception):
    pass


class ModerationStateError(Exception):
    pass


def create_report(
    db: Session, user: User, payload: SafetyReportCreate
) -> SafetyReport:
    if payload.reported_user_id == user.id:
        raise ModerationStateError("You cannot report yourself.")
    if payload.reported_user_id is not None:
        reported = db.get(User, payload.reported_user_id)
        if reported is None:
            raise ModerationNotFoundError
    if payload.ride_id is not None:
        ride = db.get(Ride, payload.ride_id)
        if ride is None or not _is_participant(db, ride, user):
            raise ModerationNotFoundError

    report = SafetyReport(
        reporter_id=user.id,
        reported_user_id=payload.reported_user_id,
        ride_id=payload.ride_id,
        category=payload.category,
        description=payload.description,
        status=SafetyReportStatus.OPEN,
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return report


def list_my_reports(db: Session, user: User) -> list[SafetyReport]:
    query = (
        select(SafetyReport)
        .where(SafetyReport.reporter_id == user.id)
        .order_by(SafetyReport.created_at.desc())
    )
    return list(db.scalars(query).all())


def list_reports(db: Session) -> list[SafetyReport]:
    query = select(SafetyReport).order_by(SafetyReport.updated_at.desc())
    return list(db.scalars(query).all())


def review_report(
    db: Session, report_id: uuid.UUID, payload: SafetyReportReview
) -> SafetyReport:
    report = db.get(SafetyReport, report_id)
    if report is None:
        raise ModerationNotFoundError

    next_status = SafetyReportStatus(payload.status)
    allowed = {
        SafetyReportStatus.UNDER_REVIEW: {SafetyReportStatus.OPEN},
        SafetyReportStatus.RESOLVED: {
            SafetyReportStatus.OPEN,
            SafetyReportStatus.UNDER_REVIEW,
        },
        SafetyReportStatus.DISMISSED: {
            SafetyReportStatus.OPEN,
            SafetyReportStatus.UNDER_REVIEW,
        },
    }
    if report.status not in allowed[next_status]:
        raise ModerationStateError("This report cannot move to that status.")
    report.status = next_status
    db.commit()
    db.refresh(report)
    return report


def list_alerts(db: Session) -> list[EmergencyAlert]:
    query = select(EmergencyAlert).order_by(EmergencyAlert.triggered_at.desc())
    return list(db.scalars(query).all())


def resolve_admin_alert(
    db: Session, alert_id: uuid.UUID, status: EmergencyAlertStatus
) -> EmergencyAlert:
    alert = db.get(EmergencyAlert, alert_id)
    if alert is None:
        raise ModerationNotFoundError
    if alert.status != EmergencyAlertStatus.ACTIVE:
        raise ModerationStateError("This alert has already been resolved.")
    alert.status = status
    alert.resolved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(alert)
    return alert
