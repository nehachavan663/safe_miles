import math
from dataclasses import dataclass
from typing import SupportsFloat

from app.algorithms.geo import (
    angular_difference_degrees,
    haversine_km,
    initial_bearing_degrees,
)
from app.core.config import settings

_DIRECTION_COMPONENT_WEIGHT = 0.75
_LENGTH_COMPONENT_WEIGHT = 0.25
_MIN_LENGTH_KM = 1e-9


@dataclass(frozen=True)
class RouteCompatibility:
    passenger_distance_km: float
    ride_distance_km: float
    direction_difference_degrees: float
    direction_similarity: float
    length_similarity: float
    score: float
    direction_compatible: bool


def evaluate_route_compatibility(
    passenger_pickup_latitude: SupportsFloat,
    passenger_pickup_longitude: SupportsFloat,
    passenger_destination_latitude: SupportsFloat,
    passenger_destination_longitude: SupportsFloat,
    ride_origin_latitude: SupportsFloat,
    ride_origin_longitude: SupportsFloat,
    ride_destination_latitude: SupportsFloat,
    ride_destination_longitude: SupportsFloat,
) -> RouteCompatibility:
    """Compare journeys using endpoint coordinates and travel bearings.

    This is a straight-line geographic approximation. It does not use road
    geometry, road distance or travel-time data.
    """
    passenger_distance = haversine_km(
        passenger_pickup_latitude,
        passenger_pickup_longitude,
        passenger_destination_latitude,
        passenger_destination_longitude,
    )
    ride_distance = haversine_km(
        ride_origin_latitude,
        ride_origin_longitude,
        ride_destination_latitude,
        ride_destination_longitude,
    )

    passenger_bearing = initial_bearing_degrees(
        passenger_pickup_latitude,
        passenger_pickup_longitude,
        passenger_destination_latitude,
        passenger_destination_longitude,
    )
    ride_bearing = initial_bearing_degrees(
        ride_origin_latitude,
        ride_origin_longitude,
        ride_destination_latitude,
        ride_destination_longitude,
    )
    direction_difference = angular_difference_degrees(
        passenger_bearing,
        ride_bearing,
    )
    direction_similarity = max(
        0.0,
        math.cos(math.radians(direction_difference)),
    )

    longest_distance = max(passenger_distance, ride_distance)
    if longest_distance <= _MIN_LENGTH_KM:
        length_similarity = 1.0
    else:
        length_similarity = (
            min(passenger_distance, ride_distance) / longest_distance
        )

    score = (
        _DIRECTION_COMPONENT_WEIGHT * direction_similarity
        + _LENGTH_COMPONENT_WEIGHT * length_similarity
    )
    direction_compatible = (
        direction_difference
        <= settings.MATCHING_MAX_DIRECTION_DEVIATION_DEGREES
    )

    return RouteCompatibility(
        passenger_distance_km=passenger_distance,
        ride_distance_km=ride_distance,
        direction_difference_degrees=direction_difference,
        direction_similarity=max(0.0, min(1.0, direction_similarity)),
        length_similarity=max(0.0, min(1.0, length_similarity)),
        score=max(0.0, min(1.0, score)),
        direction_compatible=direction_compatible,
    )
