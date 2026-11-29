import math
from typing import SupportsFloat, TypeAlias

Coordinate: TypeAlias = SupportsFloat

EARTH_RADIUS_KM = 6371.0


class InvalidCoordinateError(ValueError):
    """Raised when a latitude or longitude cannot be used safely."""


def _to_float(value: Coordinate) -> float:
    try:
        converted = float(value)
    except (TypeError, ValueError) as exc:
        raise InvalidCoordinateError("Coordinate must be a finite number.") from exc
    if not math.isfinite(converted):
        raise InvalidCoordinateError("Coordinate must be a finite number.")
    return converted


def validate_coordinates(
    latitude: Coordinate,
    longitude: Coordinate,
) -> tuple[float, float]:
    """Validate and convert a coordinate pair to floats."""
    lat = _to_float(latitude)
    lon = _to_float(longitude)
    if not -90.0 <= lat <= 90.0:
        raise InvalidCoordinateError("Latitude must be between -90 and 90.")
    if not -180.0 <= lon <= 180.0:
        raise InvalidCoordinateError("Longitude must be between -180 and 180.")
    return lat, lon


def haversine_km(
    latitude_a: Coordinate,
    longitude_a: Coordinate,
    latitude_b: Coordinate,
    longitude_b: Coordinate,
) -> float:
    """Return the great-circle distance in kilometres using the Haversine formula."""
    lat_a, lon_a = validate_coordinates(latitude_a, longitude_a)
    lat_b, lon_b = validate_coordinates(latitude_b, longitude_b)

    lat_a_rad = math.radians(lat_a)
    lat_b_rad = math.radians(lat_b)
    delta_lat = math.radians(lat_b - lat_a)
    delta_lon = math.radians(lon_b - lon_a)

    haversine = (
        math.sin(delta_lat / 2.0) ** 2
        + math.cos(lat_a_rad)
        * math.cos(lat_b_rad)
        * math.sin(delta_lon / 2.0) ** 2
    )
    haversine = min(1.0, max(0.0, haversine))
    return 2.0 * EARTH_RADIUS_KM * math.asin(math.sqrt(haversine))


def initial_bearing_degrees(
    latitude_a: Coordinate,
    longitude_a: Coordinate,
    latitude_b: Coordinate,
    longitude_b: Coordinate,
) -> float:
    """Return the initial bearing from point A to point B in degrees (0-360)."""
    lat_a, lon_a = validate_coordinates(latitude_a, longitude_a)
    lat_b, lon_b = validate_coordinates(latitude_b, longitude_b)

    if lat_a == lat_b and lon_a == lon_b:
        return 0.0

    lat_a_rad = math.radians(lat_a)
    lat_b_rad = math.radians(lat_b)
    delta_lon = math.radians(lon_b - lon_a)

    x = math.sin(delta_lon) * math.cos(lat_b_rad)
    y = math.cos(lat_a_rad) * math.sin(lat_b_rad) - math.sin(
        lat_a_rad
    ) * math.cos(lat_b_rad) * math.cos(delta_lon)
    return (math.degrees(math.atan2(x, y)) + 360.0) % 360.0


def angular_difference_degrees(first: float, second: float) -> float:
    """Return the smallest absolute difference between two bearings."""
    delta = abs((first % 360.0) - (second % 360.0))
    return min(delta, 360.0 - delta)
