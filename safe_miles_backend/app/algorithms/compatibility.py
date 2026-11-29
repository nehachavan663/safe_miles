from dataclasses import dataclass

from app.core.config import settings


@dataclass(frozen=True)
class CompatibilityScore:
    route_score: float
    time_score: float
    proximity_score: float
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
        _clamp_unit(1.0 - (pickup_distance_km / pickup_threshold))
        if pickup_threshold > 0
        else 1.0
    )
    destination_score = (
        _clamp_unit(
            1.0 - (destination_distance_km / destination_threshold)
        )
        if destination_threshold > 0
        else 1.0
    )
    return (pickup_score + destination_score) / 2.0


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
    preference_score: float,
) -> CompatibilityScore:
    """Combine normalized component scores into a 0-100 compatibility score."""
    route_weight = settings.MATCHING_WEIGHT_ROUTE
    time_weight = settings.MATCHING_WEIGHT_TIME
    proximity_weight = settings.MATCHING_WEIGHT_PROXIMITY
    preference_weight = settings.MATCHING_WEIGHT_PREFERENCE

    total_weight = (
        route_weight + time_weight + proximity_weight + preference_weight
    )
    if total_weight <= 0:
        raise ValueError("Compatibility weights must sum to a positive value.")

    components = (
        (_clamp_unit(route_score), route_weight),
        (_clamp_unit(time_score), time_weight),
        (_clamp_unit(proximity_score), proximity_weight),
        (_clamp_unit(preference_score), preference_weight),
    )
    weighted_total = sum(score * weight for score, weight in components)
    final_score = (weighted_total / total_weight) * 100.0

    return CompatibilityScore(
        route_score=components[0][0],
        time_score=components[1][0],
        proximity_score=components[2][0],
        preference_score=components[3][0],
        final_score=max(0.0, min(100.0, final_score)),
    )
