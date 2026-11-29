import uuid
from datetime import datetime, timezone
from decimal import Decimal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.models.enums import RideStatus


class RideDriverRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    full_name: str
    username: str


class RideCreate(BaseModel):
    origin_name: str = Field(min_length=2, max_length=255)
    origin_latitude: Decimal = Field(ge=-90, le=90)
    origin_longitude: Decimal = Field(ge=-180, le=180)
    destination_name: str = Field(min_length=2, max_length=255)
    destination_latitude: Decimal = Field(ge=-90, le=90)
    destination_longitude: Decimal = Field(ge=-180, le=180)
    departure_time: datetime
    available_seats: int = Field(ge=1, le=8)
    price_per_seat: Decimal = Field(ge=0, le=10000, decimal_places=2)
    vehicle_model: str | None = Field(default=None, max_length=120)
    vehicle_plate: str | None = Field(default=None, max_length=30)
    women_only: bool = True

    @field_validator("origin_name", "destination_name")
    @classmethod
    def normalize_place(cls, value: str) -> str:
        normalized = " ".join(value.split())
        if len(normalized) < 2:
            raise ValueError("Enter a valid place name.")
        return normalized

    @field_validator("vehicle_model", "vehicle_plate")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = " ".join(value.split())
        return normalized or None

    @field_validator("departure_time")
    @classmethod
    def validate_departure_time(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            raise ValueError("Departure time must include a timezone.")
        if value <= datetime.now(timezone.utc):
            raise ValueError("Departure time must be in the future.")
        return value

    @model_validator(mode="after")
    def validate_route(self) -> "RideCreate":
        if (
            self.origin_name.casefold() == self.destination_name.casefold()
            and self.origin_latitude == self.destination_latitude
            and self.origin_longitude == self.destination_longitude
        ):
            raise ValueError("Origin and destination must be different.")
        return self


class RideUpdate(BaseModel):
    origin_name: str | None = Field(default=None, min_length=2, max_length=255)
    origin_latitude: Decimal | None = Field(default=None, ge=-90, le=90)
    origin_longitude: Decimal | None = Field(default=None, ge=-180, le=180)
    destination_name: str | None = Field(
        default=None, min_length=2, max_length=255
    )
    destination_latitude: Decimal | None = Field(default=None, ge=-90, le=90)
    destination_longitude: Decimal | None = Field(
        default=None, ge=-180, le=180
    )
    departure_time: datetime | None = None
    available_seats: int | None = Field(default=None, ge=1, le=8)
    price_per_seat: Decimal | None = Field(
        default=None, ge=0, le=10000, decimal_places=2
    )
    vehicle_model: str | None = Field(default=None, max_length=120)
    vehicle_plate: str | None = Field(default=None, max_length=30)
    women_only: bool | None = None

    @field_validator("departure_time")
    @classmethod
    def validate_departure_time(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("Departure time must include a timezone.")
        if value <= datetime.now(timezone.utc):
            raise ValueError("Departure time must be in the future.")
        return value

    @field_validator("origin_name", "destination_name")
    @classmethod
    def normalize_place(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = " ".join(value.split())
        if len(normalized) < 2:
            raise ValueError("Enter a valid place name.")
        return normalized

    @field_validator("vehicle_model", "vehicle_plate")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = " ".join(value.split())
        return normalized or None


class RideRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    driver_id: uuid.UUID
    origin_name: str
    origin_latitude: Decimal
    origin_longitude: Decimal
    destination_name: str
    destination_latitude: Decimal
    destination_longitude: Decimal
    departure_time: datetime
    available_seats: int
    capacity_seats: int
    price_per_seat: Decimal
    vehicle_model: str | None
    vehicle_plate: str | None
    women_only: bool
    status: RideStatus
    created_at: datetime
    driver: RideDriverRead


class RideList(BaseModel):
    items: list[RideRead]
    total: int
