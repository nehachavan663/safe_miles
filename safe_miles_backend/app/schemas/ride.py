import uuid
from datetime import UTC, datetime
from decimal import Decimal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.models.enums import RideStatus
from app.utils.coordinates import normalize_coordinate
from app.utils.pricing import calculate_price_per_seat, calculate_total_price

VEHICLE_TYPES = frozenset({"bike", "car", "auto", "taxi", "van", "bus", "other"})
MAX_TOTAL_PRICE = Decimal("100000")


def normalize_vehicle_make(value: str) -> str:
    normalized = " ".join(value.split())
    if len(normalized) < 2:
        raise ValueError("Enter a valid vehicle make.")
    if len(normalized) > 120:
        raise ValueError("Vehicle make must be at most 120 characters.")
    return normalized


def normalize_vehicle_type(value: str) -> str:
    normalized = " ".join(value.split()).casefold()
    if normalized not in VEHICLE_TYPES:
        raise ValueError("Choose a supported vehicle type.")
    return normalized


class RideDriverRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    full_name: str
    username: str
    is_verified: bool = False
    verification_status: str = "not_started"
    average_rating: float | None = None
    rating_count: int | None = None
    completed_trips: int | None = None


class RideCreate(BaseModel):
    origin_name: str = Field(min_length=2, max_length=255)
    origin_latitude: Decimal = Field(ge=-90, le=90)
    origin_longitude: Decimal = Field(ge=-180, le=180)
    destination_name: str = Field(min_length=2, max_length=255)
    destination_latitude: Decimal = Field(ge=-90, le=90)
    destination_longitude: Decimal = Field(ge=-180, le=180)
    departure_time: datetime
    available_seats: int = Field(ge=1, le=8)
    price_per_seat: Decimal | None = Field(
        default=None, ge=0, le=10000, decimal_places=2
    )
    total_price: Decimal | None = Field(
        default=None, ge=0, le=MAX_TOTAL_PRICE, decimal_places=2
    )
    vehicle_make: str = Field(min_length=2, max_length=120)
    vehicle_type: str = Field(max_length=32)
    vehicle_plate: str | None = Field(default=None, max_length=30)
    women_only: bool = True

    @field_validator(
        "origin_latitude",
        "origin_longitude",
        "destination_latitude",
        "destination_longitude",
        mode="before",
    )
    @classmethod
    def normalize_coordinates(cls, value: object | None) -> object | None:
        return normalize_coordinate(value)

    @field_validator("origin_name", "destination_name")
    @classmethod
    def normalize_place(cls, value: str) -> str:
        normalized = " ".join(value.split())
        if len(normalized) < 2:
            raise ValueError("Enter a valid place name.")
        return normalized

    @field_validator("vehicle_make")
    @classmethod
    def validate_vehicle_make(cls, value: str) -> str:
        return normalize_vehicle_make(value)

    @field_validator("vehicle_type")
    @classmethod
    def validate_vehicle_type(cls, value: str) -> str:
        return normalize_vehicle_type(value)

    @field_validator("vehicle_plate")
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
        if value <= datetime.now(UTC):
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

    @model_validator(mode="after")
    def normalize_pricing(self) -> "RideCreate":
        if self.total_price is None and self.price_per_seat is None:
            raise ValueError("Provide a total ride price or price per seat.")
        if self.total_price is not None:
            calculated_per_seat = calculate_price_per_seat(
                self.total_price, self.available_seats
            )
            if self.price_per_seat is None:
                self.price_per_seat = calculated_per_seat
            elif self.price_per_seat != calculated_per_seat:
                raise ValueError(
                    "Price per seat must equal total price divided by available seats."
                )
        else:
            assert self.price_per_seat is not None
            self.total_price = calculate_total_price(
                self.price_per_seat, self.available_seats
            )
        assert self.total_price is not None
        if self.total_price > MAX_TOTAL_PRICE:
            raise ValueError(f"Total price must be at most {MAX_TOTAL_PRICE}.")
        return self


class RideUpdate(BaseModel):
    origin_name: str | None = Field(default=None, min_length=2, max_length=255)
    origin_latitude: Decimal | None = Field(default=None, ge=-90, le=90)
    origin_longitude: Decimal | None = Field(default=None, ge=-180, le=180)
    destination_name: str | None = Field(default=None, min_length=2, max_length=255)
    destination_latitude: Decimal | None = Field(default=None, ge=-90, le=90)
    destination_longitude: Decimal | None = Field(default=None, ge=-180, le=180)
    departure_time: datetime | None = None
    available_seats: int | None = Field(default=None, ge=1, le=8)
    price_per_seat: Decimal | None = Field(default=None, ge=0, le=10000, decimal_places=2)
    total_price: Decimal | None = Field(
        default=None, ge=0, le=MAX_TOTAL_PRICE, decimal_places=2
    )
    vehicle_make: str | None = Field(default=None, max_length=120)
    vehicle_type: str | None = Field(default=None, max_length=32)
    vehicle_plate: str | None = Field(default=None, max_length=30)
    women_only: bool | None = None

    @field_validator(
        "origin_latitude",
        "origin_longitude",
        "destination_latitude",
        "destination_longitude",
        mode="before",
    )
    @classmethod
    def normalize_coordinates(cls, value: object | None) -> object | None:
        return normalize_coordinate(value)

    @field_validator("departure_time")
    @classmethod
    def validate_departure_time(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("Departure time must include a timezone.")
        if value <= datetime.now(UTC):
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

    @field_validator("vehicle_make")
    @classmethod
    def validate_vehicle_make(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return normalize_vehicle_make(value)

    @field_validator("vehicle_type")
    @classmethod
    def validate_vehicle_type(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return normalize_vehicle_type(value)

    @field_validator("vehicle_plate")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = " ".join(value.split())
        return normalized or None

    @model_validator(mode="after")
    def validate_route(self) -> "RideUpdate":
        origin_coords = (self.origin_latitude, self.origin_longitude)
        has_orig_coords = any(c is not None for c in origin_coords)
        if has_orig_coords and not all(c is not None for c in origin_coords):
            raise ValueError("Both origin latitude and longitude must be provided together.")

        dest_coords = (self.destination_latitude, self.destination_longitude)
        has_dest_coords = any(c is not None for c in dest_coords)
        if has_dest_coords and not all(c is not None for c in dest_coords):
            raise ValueError("Both destination latitude and longitude must be provided together.")

        if (
            self.origin_name is not None
            and self.destination_name is not None
            and self.origin_name.casefold() == self.destination_name.casefold()
            and self.origin_latitude is not None
            and self.destination_latitude is not None
            and self.origin_latitude == self.destination_latitude
            and self.origin_longitude == self.destination_longitude
        ):
            raise ValueError("Origin and destination must be different.")
        return self

    @model_validator(mode="after")
    def validate_pricing(self) -> "RideUpdate":
        if (
            self.total_price is not None
            and self.price_per_seat is not None
            and self.available_seats is not None
        ):
            expected = calculate_price_per_seat(
                self.total_price, self.available_seats
            )
            if self.price_per_seat != expected:
                raise ValueError(
                    "Price per seat must equal total price divided by available seats."
                )
        return self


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
    total_price: Decimal | None = None
    vehicle_make: str | None
    vehicle_type: str | None
    vehicle_plate: str | None
    women_only: bool
    status: RideStatus
    created_at: datetime
    driver: RideDriverRead
    pickup_distance_km: float | None = None
    destination_distance_km: float | None = None


class RideList(BaseModel):
    items: list[RideRead]
    total: int
