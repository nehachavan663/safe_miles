import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import BookingStatus, RideRequestStatus
from app.schemas.ride import RideDriverRead


class JoinRequestCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ride_id: uuid.UUID
    seats_requested: int = Field(ge=1, le=8)


class BookingRideRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    origin_name: str
    destination_name: str
    departure_time: datetime
    available_seats: int
    capacity_seats: int
    price_per_seat: Decimal
    vehicle_make: str | None = None
    vehicle_type: str | None = None
    vehicle_plate: str | None = None
    women_only: bool
    status: str
    driver: RideDriverRead


class RequestPassengerRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    full_name: str
    username: str


class JoinRequestRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    ride_id: uuid.UUID | None
    ride: BookingRideRead | None
    passenger: RequestPassengerRead
    pickup_name: str
    dropoff_name: str
    desired_departure_time: datetime
    seats_requested: int
    status: RideRequestStatus
    created_at: datetime


class BookingRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    ride_id: uuid.UUID
    ride: BookingRideRead
    passenger: RequestPassengerRead
    seats_booked: int
    total_price: Decimal
    status: BookingStatus
    created_at: datetime


class NotificationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    type: str
    title: str
    message: str
    reference_id: str | None
    is_read: bool
    created_at: datetime
