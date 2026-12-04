from datetime import UTC, datetime, timedelta, timezone
from types import SimpleNamespace

import pytest

from app.algorithms.compatibility import (
    driver_trust_compatibility,
    preference_compatibility,
    proximity_compatibility,
    seat_availability_compatibility,
    weighted_compatibility,
)
from app.algorithms.geo import (
    InvalidCoordinateError,
    angular_difference_degrees,
    haversine_km,
    initial_bearing_degrees,
)
from app.algorithms.route_matching import evaluate_route_compatibility
from app.algorithms.time_matching import (
    InvalidDepartureTimeError,
    evaluate_time_compatibility,
)
from app.services.matching_service import (
    effective_available_seats,
    has_sufficient_seats,
)

BASE_TIME = datetime(2030, 1, 1, 8, 0, tzinfo=UTC)


def test_haversine_identical_coordinates_returns_zero() -> None:
    assert haversine_km(12.9719, 77.6412, 12.9719, 77.6412) == pytest.approx(
        0.0,
        abs=1e-9,
    )


def test_haversine_known_coordinate_pair_returns_reasonable_distance() -> None:
    assert haversine_km(0.0, 0.0, 1.0, 0.0) == pytest.approx(
        111.19,
        rel=0.01,
    )


@pytest.mark.parametrize("latitude", [-91, 91, 100])
def test_haversine_rejects_invalid_latitude(latitude: float) -> None:
    with pytest.raises(InvalidCoordinateError):
        haversine_km(latitude, 0.0, 0.0, 0.0)


@pytest.mark.parametrize("longitude", [-181, 181, 200])
def test_haversine_rejects_invalid_longitude(longitude: float) -> None:
    with pytest.raises(InvalidCoordinateError):
        haversine_km(0.0, longitude, 0.0, 0.0)


def test_haversine_rejects_non_finite_values() -> None:
    with pytest.raises(InvalidCoordinateError):
        haversine_km(float("nan"), 0.0, 0.0, 0.0)
    with pytest.raises(InvalidCoordinateError):
        haversine_km(0.0, float("inf"), 0.0, 0.0)


def test_bearing_helpers_return_cardinal_directions() -> None:
    assert initial_bearing_degrees(0.0, 0.0, 1.0, 0.0) == pytest.approx(0.0)
    assert initial_bearing_degrees(0.0, 0.0, 0.0, 1.0) == pytest.approx(90.0)
    assert angular_difference_degrees(350.0, 10.0) == pytest.approx(20.0)
    assert angular_difference_degrees(90.0, 270.0) == pytest.approx(180.0)


def test_time_compatibility_exact_departure() -> None:
    result = evaluate_time_compatibility(BASE_TIME, BASE_TIME, 30)
    assert result.difference_minutes == pytest.approx(0.0)
    assert result.score == pytest.approx(1.0)
    assert result.within_window is True


def test_time_compatibility_ten_minutes_earlier() -> None:
    result = evaluate_time_compatibility(
        BASE_TIME,
        BASE_TIME - timedelta(minutes=10),
        30,
    )
    assert result.difference_minutes == pytest.approx(10.0)
    assert result.score == pytest.approx(1.0 - (10.0 / 30.0))
    assert result.within_window is True


def test_time_compatibility_twenty_minutes_later() -> None:
    result = evaluate_time_compatibility(
        BASE_TIME,
        BASE_TIME + timedelta(minutes=20),
        30,
    )
    assert result.difference_minutes == pytest.approx(20.0)
    assert result.score == pytest.approx(1.0 - (20.0 / 30.0))
    assert result.within_window is True


def test_time_compatibility_outside_window_is_ineligible() -> None:
    result = evaluate_time_compatibility(
        BASE_TIME,
        BASE_TIME + timedelta(minutes=31),
        30,
    )
    assert result.difference_minutes == pytest.approx(31.0)
    assert result.score == pytest.approx(0.0)
    assert result.within_window is False


def test_time_compatibility_handles_timezone_offsets() -> None:
    india_time = timezone(timedelta(hours=5, minutes=30))
    desired = datetime(2030, 1, 1, 13, 30, tzinfo=india_time)
    ride = datetime(2030, 1, 1, 8, 0, tzinfo=UTC)
    result = evaluate_time_compatibility(desired, ride, 15)
    assert result.difference_minutes == pytest.approx(0.0)
    assert result.within_window is True


def test_time_compatibility_rejects_naive_datetimes() -> None:
    with pytest.raises(InvalidDepartureTimeError):
        evaluate_time_compatibility(
            datetime(2030, 1, 1, 8, 0),
            BASE_TIME,
            30,
        )
    with pytest.raises(InvalidDepartureTimeError):
        evaluate_time_compatibility(
            BASE_TIME,
            datetime(2030, 1, 1, 8, 0),
            30,
        )


def test_time_compatibility_rejects_negative_flexibility() -> None:
    with pytest.raises(InvalidDepartureTimeError):
        evaluate_time_compatibility(BASE_TIME, BASE_TIME, -1)


def test_route_compatibility_same_direction_scores_high() -> None:
    result = evaluate_route_compatibility(
        12.9719,
        77.6412,
        12.9352,
        77.6245,
        12.9719,
        77.6412,
        12.9352,
        77.6245,
    )
    assert result.direction_compatible is True
    assert result.direction_difference_degrees == pytest.approx(0.0)
    assert result.score > 0.99


def test_route_compatibility_opposite_direction_is_incompatible() -> None:
    result = evaluate_route_compatibility(
        12.9719,
        77.6412,
        12.9352,
        77.6245,
        12.9352,
        77.6245,
        12.9719,
        77.6412,
    )
    assert result.direction_compatible is False
    assert result.direction_difference_degrees == pytest.approx(180.0, abs=0.1)
    assert result.direction_similarity == pytest.approx(0.0, abs=0.01)


def test_proximity_score_decreases_as_distance_increases() -> None:
    assert proximity_compatibility(0.0, 0.0) == pytest.approx(1.0)
    assert proximity_compatibility(2.5, 2.5) == pytest.approx(0.5)
    assert proximity_compatibility(10.0, 10.0) == pytest.approx(0.0)


def test_preference_compatibility() -> None:
    assert preference_compatibility(True, True) == pytest.approx(1.0)
    assert preference_compatibility(False, True) == pytest.approx(0.0)
    assert preference_compatibility(False, False) == pytest.approx(1.0)


def test_weighted_compatibility_perfect_score_is_one_hundred() -> None:
    result = weighted_compatibility(1.0, 1.0, 1.0, 1.0, 1.0, 1.0)
    assert result.final_score == pytest.approx(100.0)
    assert 0.0 <= result.final_score <= 100.0


def test_weighted_compatibility_partial_score_is_bounded() -> None:
    result = weighted_compatibility(0.5, 0.5, 0.5, 0.5, 0.5, 0.5)
    assert result.final_score == pytest.approx(50.0)
    assert 0.0 <= result.final_score <= 100.0


def test_weighted_compatibility_clamps_out_of_range_components() -> None:
    high = weighted_compatibility(2.0, 2.0, 2.0, 2.0, 2.0, 2.0)
    low = weighted_compatibility(-1.0, -1.0, -1.0, -1.0, -1.0, -1.0)
    assert high.final_score == pytest.approx(100.0)
    assert low.final_score == pytest.approx(0.0)


def test_weighted_compatibility_lower_for_larger_distance_and_time() -> None:
    closer = weighted_compatibility(0.9, 0.9, 0.9, 1.0, 1.0, 1.0)
    farther = weighted_compatibility(0.9, 0.9, 0.2, 1.0, 1.0, 1.0)
    later = weighted_compatibility(0.9, 0.2, 0.9, 1.0, 1.0, 1.0)
    assert closer.final_score > farther.final_score
    assert closer.final_score > later.final_score


def test_seat_availability_compatibility_uses_free_capacity_share() -> None:
    assert seat_availability_compatibility(3, 3) == pytest.approx(1.0)
    assert seat_availability_compatibility(1, 3) == pytest.approx(1 / 3)
    assert seat_availability_compatibility(0, 3) == pytest.approx(0.0)
    assert seat_availability_compatibility(1, 0) == pytest.approx(0.0)


def test_driver_trust_compatibility_does_not_invent_missing_data() -> None:
    assert driver_trust_compatibility(None, 0, 0) == pytest.approx(0.0)
    assert driver_trust_compatibility(5.0, 1, 0) == pytest.approx(0.15)
    assert driver_trust_compatibility(5.0, 5, 0) == pytest.approx(0.75)
    assert driver_trust_compatibility(4.8, 12, 20) == pytest.approx(0.97)


def test_seat_availability_helpers() -> None:
    ride = SimpleNamespace(available_seats=2)
    assert effective_available_seats(ride) == 2
    assert has_sufficient_seats(ride, 1) is True
    assert has_sufficient_seats(ride, 2) is True
    assert has_sufficient_seats(ride, 3) is False


def test_seat_availability_rejects_invalid_request() -> None:
    ride = SimpleNamespace(available_seats=2)
    with pytest.raises(ValueError):
        has_sufficient_seats(ride, 0)
