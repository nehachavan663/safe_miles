from dataclasses import dataclass
from datetime import datetime, timezone

_TIME_TOLERANCE_MINUTES = 1e-9


class InvalidDepartureTimeError(ValueError):
    """Raised when departure times cannot be compared safely."""


@dataclass(frozen=True)
class TimeCompatibility:
    difference_minutes: float
    score: float
    within_window: bool


def ensure_timezone_aware(value: datetime) -> datetime:
    """Return a UTC-normalized datetime or raise for naive values."""
    if value.tzinfo is None or value.utcoffset() is None:
        raise InvalidDepartureTimeError(
            "Departure times must include timezone information."
        )
    return value.astimezone(timezone.utc)


def departure_difference_minutes(
    desired_departure_time: datetime,
    ride_departure_time: datetime,
) -> float:
    """Return the absolute difference in minutes between two aware datetimes."""
    desired = ensure_timezone_aware(desired_departure_time)
    ride = ensure_timezone_aware(ride_departure_time)
    return abs((ride - desired).total_seconds()) / 60.0


def evaluate_time_compatibility(
    desired_departure_time: datetime,
    ride_departure_time: datetime,
    flexibility_minutes: int,
) -> TimeCompatibility:
    """Score how closely a ride's departure matches the requested time window."""
    if flexibility_minutes < 0:
        raise InvalidDepartureTimeError("Time flexibility cannot be negative.")

    difference = departure_difference_minutes(
        desired_departure_time,
        ride_departure_time,
    )
    within_window = difference <= flexibility_minutes + _TIME_TOLERANCE_MINUTES

    if not within_window:
        return TimeCompatibility(
            difference_minutes=difference,
            score=0.0,
            within_window=False,
        )

    if difference <= _TIME_TOLERANCE_MINUTES:
        score = 1.0
    elif flexibility_minutes == 0:
        score = 0.0
    else:
        score = 1.0 - (difference / flexibility_minutes)

    return TimeCompatibility(
        difference_minutes=difference,
        score=max(0.0, min(1.0, score)),
        within_window=True,
    )
