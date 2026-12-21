import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models.enums import (
    DeliveryChannel,
    DeliveryStatus,
    EmergencyAlertStatus,
    SafetyReportStatus,
)
from app.schemas.user import normalize_full_name, normalize_phone
from app.utils.coordinates import normalize_accuracy, normalize_coordinate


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
    # GPS accuracy in metres from the browser Geolocation API (optional)
    accuracy: Decimal | None = Field(default=None, ge=0, le=100000, decimal_places=2)

    @field_validator("latitude", "longitude", mode="before")
    @classmethod
    def normalize_coordinates(cls, value: object | None) -> object | None:
        return normalize_coordinate(value)

    @field_validator("accuracy", mode="before")
    @classmethod
    def normalize_location_accuracy(cls, value: object | None) -> object | None:
        return normalize_accuracy(value)


class TripLocationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    ride_id: uuid.UUID
    user_id: uuid.UUID | None
    latitude: Decimal
    longitude: Decimal
    accuracy: Decimal | None = None
    recorded_at: datetime


class LatestTripLocationsRead(BaseModel):
    """Latest location for each sharing participant in an ongoing trip."""

    locations: list[TripLocationRead]
    # UUIDs of participants who are authorized but have not shared a location yet
    pending_user_ids: list[uuid.UUID]


ExternalDeliveryState = Literal[
    "none", "unavailable", "queued", "accepted", "partial", "delivered", "failed"
]
DeliveryMode = Literal["disabled", "mock", "sandbox", "live"]


class EmergencyAlertCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ride_id: uuid.UUID | None = None
    latitude: Decimal | None = Field(default=None, ge=-90, le=90, decimal_places=6)
    longitude: Decimal | None = Field(default=None, ge=-180, le=180, decimal_places=6)
    accuracy: Decimal | None = Field(default=None, ge=0, le=100000, decimal_places=2)
    message: str | None = Field(default=None, max_length=400)

    @field_validator("latitude", "longitude", mode="before")
    @classmethod
    def normalize_coordinates(cls, value: object | None) -> object | None:
        return normalize_coordinate(value)

    @field_validator("accuracy", mode="before")
    @classmethod
    def normalize_location_accuracy(cls, value: object | None) -> object | None:
        return normalize_accuracy(value)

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
    location_recorded_at: datetime | None = None
    location_accuracy: Decimal | None = None
    message: str | None
    status: EmergencyAlertStatus
    triggered_at: datetime
    resolved_at: datetime | None


def mask_recipient(value: str, channel: DeliveryChannel) -> str:
    if channel == DeliveryChannel.EMAIL:
        local, separator, domain = value.partition("@")
        if not separator:
            return "***"
        prefix = local[:1] if local else "*"
        return f"{prefix}***@{domain}"
    digits = "".join(character for character in value if character.isdigit())
    if len(digits) <= 4:
        return "***"
    return f"+***{digits[-4:]}"


class EmergencyDeliveryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    emergency_alert_id: uuid.UUID
    trusted_contact_id: uuid.UUID | None
    contact_name: str | None = None
    channel: DeliveryChannel
    recipient: str
    provider: str
    status: DeliveryStatus
    attempt_count: int
    last_attempt_at: datetime | None
    next_retry_at: datetime | None
    delivered_at: datetime | None
    failed_at: datetime | None
    failure_code: str | None
    failure_reason: str | None
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_delivery(cls, delivery: object) -> "EmergencyDeliveryRead":
        model = cls.model_validate(delivery)
        return model.model_copy(
            update={"recipient": mask_recipient(model.recipient, model.channel)}
        )


class EmergencyLocationInfo(BaseModel):
    available: bool
    latitude: Decimal | None = None
    longitude: Decimal | None = None
    accuracy: Decimal | None = None
    recorded_at: datetime | None = None
    is_stale: bool = False
    note: str | None = None


class EmergencyAccessSummary(BaseModel):
    issued: int = 0
    active: int = 0
    revoked: int = 0
    expired: int = 0


class EmergencyDeliveryConfig(BaseModel):
    delivery_mode: DeliveryMode = "disabled"
    email_provider: str = "resend"
    email_enabled: bool = False
    email_credentials_configured: bool = False
    email_delivery_ready: bool = False
    sms_enabled: bool = False
    sms_credentials_configured: bool = False
    sms_delivery_ready: bool = False


class EmergencyAlertDeliveryState(BaseModel):
    external_delivery: ExternalDeliveryState = "none"
    delivery_mode: DeliveryMode = "disabled"
    deliveries: list[EmergencyDeliveryRead] = Field(default_factory=list)


class EmergencyAlertDetail(EmergencyAlertDeliveryState):
    alert: EmergencyAlertRead
    location: EmergencyLocationInfo
    access: EmergencyAccessSummary


class EmergencyAlertResponse(EmergencyAlertDeliveryState):
    alert: EmergencyAlertRead
    in_app_notifications_created: int
    location_available: bool = False
    location_note: str | None = None
    is_stale: bool = False


class EmergencyAccessRead(BaseModel):
    alert_id: uuid.UUID
    alert_status: EmergencyAlertStatus
    display_name: str
    latitude: Decimal | None
    longitude: Decimal | None
    location_recorded_at: datetime | None
    location_accuracy: Decimal | None
    is_stale: bool
    location_note: str | None
    expires_at: datetime


class AdminDeliveryCounts(BaseModel):
    sms: int = 0
    email: int = 0
    pending: int = 0
    accepted: int = 0
    confirmed: int = 0
    failed: int = 0
    retrying: int = 0


class AdminEmergencyAlertRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    alert: EmergencyAlertRead
    display_name: str
    location_available: bool
    resolution_status: EmergencyAlertStatus
    counts: AdminDeliveryCounts
    active_tokens: int


class AdminRetryResult(BaseModel):
    requeued: int
    skipped: int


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
