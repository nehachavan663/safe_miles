import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models.enums import EmergencyAlertStatus, SafetyReportStatus
from app.schemas.user import normalize_full_name, normalize_phone


def _valid_phone(value: str) -> bool:
    digits = value.lstrip("+")
    return 7 <= len(digits) <= 20 and digits.isdigit()


class TrustedContactCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(max_length=20)
    email: EmailStr | None = Field(default=None, max_length=255)
    relationship: str | None = Field(default=None, max_length=60)
    is_primary: bool = False

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        normalized = normalize_full_name(value)
        if len(normalized) < 2:
            raise ValueError("Enter a contact name.")
        return normalized

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        normalized = normalize_phone(value)
        if not _valid_phone(normalized):
            raise ValueError("Enter a valid phone number.")
        return normalized

    @field_validator("email", "relationship")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = " ".join(value.split())
        return normalized or None


class TrustedContactUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=20)
    email: EmailStr | None = Field(default=None, max_length=255)
    relationship: str | None = Field(default=None, max_length=60)
    is_primary: bool | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = normalize_full_name(value)
        if len(normalized) < 2:
            raise ValueError("Enter a contact name.")
        return normalized

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = normalize_phone(value)
        if not _valid_phone(normalized):
            raise ValueError("Enter a valid phone number.")
        return normalized

    @field_validator("email", "relationship")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = " ".join(value.split())
        return normalized or None


class TrustedContactRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    phone: str
    email: str | None
    relationship: str | None = Field(
        default=None,
        validation_alias=AliasChoices("relationship", "relationship_type"),
    )
    is_primary: bool
    created_at: datetime
    updated_at: datetime


class TripLocationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    latitude: Decimal = Field(ge=-90, le=90, decimal_places=6)
    longitude: Decimal = Field(ge=-180, le=180, decimal_places=6)


class TripLocationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    ride_id: uuid.UUID
    user_id: uuid.UUID | None
    latitude: Decimal
    longitude: Decimal
    recorded_at: datetime


class EmergencyAlertCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ride_id: uuid.UUID | None = None
    latitude: Decimal | None = Field(default=None, ge=-90, le=90, decimal_places=6)
    longitude: Decimal | None = Field(
        default=None, ge=-180, le=180, decimal_places=6
    )
    message: str | None = Field(default=None, max_length=400)

    @field_validator("message")
    @classmethod
    def normalize_message(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = " ".join(value.split())
        return normalized or None


class EmergencyAlertRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    ride_id: uuid.UUID | None
    latitude: Decimal | None
    longitude: Decimal | None
    message: str | None
    status: EmergencyAlertStatus
    triggered_at: datetime
    resolved_at: datetime | None


class EmergencyAlertResponse(BaseModel):
    alert: EmergencyAlertRead
    in_app_notifications_created: int
    external_delivery: Literal["none"] = "none"


class EmergencyAlertResolution(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["resolved", "false_alarm"]


class RatingCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ride_id: uuid.UUID
    reviewee_id: uuid.UUID
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=1000)

    @field_validator("comment")
    @classmethod
    def normalize_comment(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = " ".join(value.split())
        return normalized or None


class RatingRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    ride_id: uuid.UUID
    reviewer_id: uuid.UUID
    reviewee_id: uuid.UUID
    rating: int
    comment: str | None
    created_at: datetime


class SafetyReportCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reported_user_id: uuid.UUID | None = None
    ride_id: uuid.UUID | None = None
    category: str = Field(min_length=2, max_length=60)
    description: str = Field(min_length=10, max_length=2000)

    @field_validator("category", "description")
    @classmethod
    def normalize_text(cls, value: str) -> str:
        normalized = " ".join(value.split())
        if len(normalized) < 2:
            raise ValueError("Enter a valid report.")
        return normalized


class SafetyReportRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    reporter_id: uuid.UUID
    reported_user_id: uuid.UUID | None
    ride_id: uuid.UUID | None
    category: str
    description: str
    status: SafetyReportStatus
    created_at: datetime
    updated_at: datetime


class SafetyReportReview(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["under_review", "resolved", "dismissed"]
