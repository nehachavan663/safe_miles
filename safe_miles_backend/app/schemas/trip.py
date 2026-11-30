import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict

from app.models.enums import BookingStatus, RideStatus
from app.schemas.booking import RequestPassengerRead
from app.schemas.ride import RideDriverRead


class TripBookingRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    passenger: RequestPassengerRead
    seats_booked: int
    total_price: Decimal
    status: BookingStatus
    created_at: datetime


class TripRead(BaseModel):
    id: uuid.UUID
    status: RideStatus
    origin_name: str
    origin_latitude: Decimal
    origin_longitude: Decimal
    destination_name: str
    destination_latitude: Decimal
    destination_longitude: Decimal
    departure_time: datetime
    started_at: datetime | None
    completed_at: datetime | None
    available_seats: int
    capacity_seats: int
    price_per_seat: Decimal
    vehicle_make: str | None
    vehicle_type: str | None
    vehicle_plate: str | None
    women_only: bool
    driver: RideDriverRead
    bookings: list[TripBookingRead]
    viewer_role: str
    your_booking: TripBookingRead | None
