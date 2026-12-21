from pydantic import BaseModel, ConfigDict


class UserPreferencesRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    booking_notifications: bool
    ride_notifications: bool
    trip_notifications: bool
    allow_trip_location_sharing: bool


class UserPreferencesUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    booking_notifications: bool | None = None
    ride_notifications: bool | None = None
    trip_notifications: bool | None = None
    allow_trip_location_sharing: bool | None = None
