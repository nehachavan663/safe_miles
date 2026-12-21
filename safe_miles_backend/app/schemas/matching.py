import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.core.config import settings
from app.models.enums import RideStatus
from app.schemas.ride import RideDriverRead
from app.utils.coordinates import normalize_coordinate


class RideMatchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pickup_name: str = Field(min_length=2, max_length=255)
    pickup_latitude: Decimal = Field(ge=-90, le=90)
    pickup_longitude: Decimal = Field(ge=-180, le=180)
    destination_name: str = Field(min_length=2, max_length=255)
    destination_latitude: Decimal = Field(ge=-90, le=90)
    destination_longitude: Decimal = Field(ge=-180, le=180)
    desired_departure_time: datetime
    time_flexibility_minutes: int = Field(
        default=30,
        ge=0,
        le=settings.MATCHING_MAX_TIME_FLEXIBILITY_MINUTES,
    )
    seats_required: int = Field(default=1, ge=1, le=8)
    women_only: bool = False

    @field_validator(
        "pickup_latitude",
        "pickup_longitude",
        "destination_latitude",
        "destination_longitude",
        mode="before",
    )
    @classmethod
    def normalize_coordinates(cls, value: object | None) -> object | None:
        return normalize_coordinate(value)

    @field_validator("pickup_name", "destination_name")
    @classmethod
    def normalize_place(cls, value: str) -> str:
        normalized = " ".join(value.split())
        if len(normalized) < 2:
            raise ValueError("Enter a valid place name.")
        return normalized

    @field_validator("desired_departure_time")
    @classmethod
    def validate_departure_time(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("Desired departure time must include a timezone.")
        return value

    @model_validator(mode="after")
    def validate_route(self) -> "RideMatchRequest":
        if (
            self.pickup_latitude == self.destination_latitude
            and self.pickup_longitude == self.destination_longitude
        ):
            raise ValueError("Pickup and destination coordinates must be different.")
        return self


class MatchSearchSummary(BaseModel):
    pickup_name: str
    pickup_latitude: Decimal
    pickup_longitude: Decimal
    destination_name: str
    destination_latitude: Decimal
    destination_longitude: Decimal
    desired_departure_time: datetime
    time_flexibility_minutes: int
    seats_required: int
    women_only: bool
    women_only_eligible: bool
    eligibility_note: str | None = None


class RideMatchRead(BaseModel):
    ride_id: uuid.UUID
    driver: RideDriverRead
    origin_name: str
    origin_latitude: Decimal
    origin_longitude: Decimal
    destination_name: str
    destination_latitude: Decimal
    destination_longitude: Decimal
    departure_time: datetime
    available_seats: int
    price_per_seat: Decimal
    total_price: Decimal | None = None
    vehicle_make: str | None
    vehicle_type: str | None
    vehicle_plate: str | None
    women_only: bool
    status: RideStatus
    match_rank: int
    compatibility_score: float
    route_compatibility_score: float
    time_compatibility_score: float
    proximity_score: float
    seat_compatibility_score: float
    trust_score: float
    preference_score: float
    pickup_distance_km: float
    destination_distance_km: float
    departure_time_difference_minutes: float
    direction_difference_degrees: float
    explanations: list[str]
    route_estimation_note: str


class RideMatchesResponse(BaseModel):
    matches: list[RideMatchRead]
    total_matches: int
    candidates_evaluated: int
    search: MatchSearchSummary
