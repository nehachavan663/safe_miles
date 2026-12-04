from dataclasses import dataclass

from app.core.config import settings


@dataclass(frozen=True)
class CompatibilityScore:
    route_score: float
    time_score: float
    proximity_score: float
    seat_score: float
    trust_score: float
    preference_score: float
    final_score: float


def _clamp_unit(value: float) -> float:
    return max(0.0, min(1.0, value))


def proximity_compatibility(
    pickup_distance_km: float,
    destination_distance_km: float,
) -> float:
    """Score pickup and destination proximity against configured thresholds."""
    pickup_threshold = settings.MATCHING_PICKUP_MAX_KM
    destination_threshold = settings.MATCHING_DESTINATION_MAX_KM

    pickup_score = (
        _clamp_unit(1.0 - (pickup_distance_km / pickup_threshold)) if pickup_threshold > 0 else 1.0
    )
    destination_score = (
        _clamp_unit(1.0 - (destination_distance_km / destination_threshold))
        if destination_threshold > 0
        else 1.0
    )
    return (pickup_score + destination_score) / 2.0


def seat_availability_compatibility(
    available_seats: int,
    capacity_seats: int,
) -> float:
    """Score free-seat abundance as a share of the ride's capacity."""
    if capacity_seats <= 0:
        return 0.0
    return _clamp_unit(available_seats / capacity_seats)


def driver_trust_compatibility(
    average_rating: float | None,
    rating_count: int,
    completed_trips: int,
) -> float:
    """Score genuine rating and completed-trip evidence without inventing data.

    A driver with no ratings and no completed trips receives zero trust signal.
    Rating evidence is confidence-weighted so a single review does not max out
    the component. Completed trips provide a smaller, separate experience signal.
    """
    rating_signal = 0.0
    if average_rating is not None and rating_count > 0:
        rating_signal = _clamp_unit(average_rating / 5.0) * _clamp_unit(rating_count / 5.0)
    experience_signal = _clamp_unit(completed_trips / 5.0)
    return _clamp_unit((0.75 * rating_signal) + (0.25 * experience_signal))


def preference_compatibility(
    ride_women_only: bool,
    passenger_wants_women_only: bool,
) -> float:
    """Return whether the ride satisfies the passenger's women-only preference."""
    if passenger_wants_women_only:
        return 1.0 if ride_women_only else 0.0
    return 1.0


def weighted_compatibility(
    route_score: float,
    time_score: float,
    proximity_score: float,
    preference_score: float = 1.0,
    seat_score: float = 1.0,
    trust_score: float = 1.0,
) -> CompatibilityScore:
    """Combine normalized component scores into a 0-100 compatibility score."""
    route_weight = settings.MATCHING_WEIGHT_ROUTE
    proximity_weight = settings.MATCHING_WEIGHT_PROXIMITY
    time_weight = settings.MATCHING_WEIGHT_TIME
    seat_weight = settings.MATCHING_WEIGHT_SEATS
    trust_weight = settings.MATCHING_WEIGHT_TRUST
    preference_weight = settings.MATCHING_WEIGHT_PREFERENCE

    total_weight = (
        route_weight
        + proximity_weight
        + time_weight
        + seat_weight
        + trust_weight
        + preference_weight
    )
    if total_weight <= 0:
        raise ValueError("Compatibility weights must sum to a positive value.")

    components = (
        (_clamp_unit(route_score), route_weight),
        (_clamp_unit(time_score), time_weight),
        (_clamp_unit(proximity_score), proximity_weight),
        (_clamp_unit(preference_score), preference_weight),
        (_clamp_unit(seat_score), seat_weight),
        (_clamp_unit(trust_score), trust_weight),
    )
    weighted_total = sum(score * weight for score, weight in components)
    final_score = (weighted_total / total_weight) * 100.0

    return CompatibilityScore(
        route_score=components[0][0],
        time_score=components[1][0],
        proximity_score=components[2][0],
        preference_score=components[3][0],
        seat_score=components[4][0],
        trust_score=components[5][0],
        final_score=max(0.0, min(100.0, final_score)),
    )
