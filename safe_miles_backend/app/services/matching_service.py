from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.algorithms.compatibility import (
    preference_compatibility,
    proximity_compatibility,
    weighted_compatibility,
)
from app.algorithms.geo import InvalidCoordinateError, haversine_km
from app.algorithms.route_matching import (
    RouteCompatibility,
    evaluate_route_compatibility,
)
from app.algorithms.time_matching import (
    InvalidDepartureTimeError,
    TimeCompatibility,
    ensure_timezone_aware,
    evaluate_time_compatibility,
)
from app.core.config import settings
from app.models.enums import RideStatus
from app.models.ride import Ride
from app.models.user import User
from app.schemas.matching import (
    MatchSearchSummary,
    RideMatchRead,
    RideMatchRequest,
    RideMatchesResponse,
)
from app.schemas.ride import RideDriverRead

WOMEN_ONLY_ELIGIBLE_GENDERS = frozenset({"woman"})
ROUTE_ESTIMATION_NOTE = (
    "Route compatibility is estimated from endpoint coordinates; actual "
    "road-route overlap, road distance and travel time have not been verified."
)


class WomenOnlyEligibilityError(Exception):
    """Raised when the caller cannot search women-only rides."""


def is_women_only_eligible(user: User) -> bool:
    """Return whether the profile establishes women-only ride eligibility."""
    gender = (user.gender or "").strip().lower()
    return gender in WOMEN_ONLY_ELIGIBLE_GENDERS


def eligibility_note(user: User) -> str | None:
    """Return a non-sensitive note when women-only eligibility is unavailable."""
    if is_women_only_eligible(user):
        return None
    return (
        "Women-only eligibility could not be established from this profile, "
        "so women-only rides are excluded from these results."
    )


def effective_available_seats(ride: Ride) -> int:
    """Return the ride's currently available seats.

    ``rides.available_seats`` is the authoritative availability value in the
    current schema. There is no booking or ride-request workflow that reserves
    seats yet, so historical request statuses are intentionally not subtracted.
    """
    return max(int(ride.available_seats), 0)


def has_sufficient_seats(ride: Ride, seats_requested: int) -> bool:
    """Return whether the ride can accommodate the requested seat count."""
    if seats_requested < 1:
        raise ValueError("Seats requested must be a positive integer.")
    return effective_available_seats(ride) >= seats_requested


def _candidate_rides(
    db: Session,
    passenger: User,
    request: RideMatchRequest,
) -> list[Ride]:
    desired_departure = ensure_timezone_aware(request.desired_departure_time)
    window_start = desired_departure - timedelta(
        minutes=request.time_flexibility_minutes
    )
    window_end = desired_departure + timedelta(
        minutes=request.time_flexibility_minutes
    )

    query = (
        select(Ride)
        .options(joinedload(Ride.driver))
        .where(
            Ride.status == RideStatus.SCHEDULED,
            Ride.departure_time > datetime.now(timezone.utc),
            Ride.departure_time >= window_start,
            Ride.departure_time <= window_end,
            Ride.driver_id != passenger.id,
            Ride.available_seats >= request.seats_required,
        )
    )

    if request.women_only:
        query = query.where(Ride.women_only.is_(True))
    elif not is_women_only_eligible(passenger):
        query = query.where(Ride.women_only.is_(False))

    query = query.order_by(Ride.departure_time.asc(), Ride.id.asc())
    return list(db.scalars(query).all())


def _format_distance_explanation(
    label: str,
    distance_km: float,
) -> str:
    if distance_km < 0.05:
        return f"{label} is at your requested location."
    return f"{label} is approximately {distance_km:.1f} km from your request."


def _format_time_explanation(
    ride_departure_time: datetime,
    request: RideMatchRequest,
    time_compatibility: TimeCompatibility,
) -> str:
    difference = time_compatibility.difference_minutes
    if difference < 0.5:
        return "Departure matches your preferred time."

    ride_departure = ensure_timezone_aware(ride_departure_time)
    desired_departure = ensure_timezone_aware(request.desired_departure_time)
    direction = "after" if ride_departure > desired_departure else "before"
    return (
        f"Departure is {difference:.0f} minutes {direction} your preferred "
        "time."
    )


def _build_explanations(
    ride: Ride,
    request: RideMatchRequest,
    pickup_distance_km: float,
    destination_distance_km: float,
    route_compatibility: RouteCompatibility,
    time_compatibility: TimeCompatibility,
) -> list[str]:
    direction_degrees = route_compatibility.direction_difference_degrees
    direction_unit = "degree" if round(direction_degrees) == 1 else "degrees"
    explanations = [
        _format_distance_explanation("Pickup", pickup_distance_km),
        _format_distance_explanation(
            "Destination",
            destination_distance_km,
        ),
        _format_time_explanation(
            ride.departure_time,
            request,
            time_compatibility,
        ),
        (
            f"{effective_available_seats(ride)} seats are available, and you "
            f"requested {request.seats_required}."
        ),
        (
            "Travel direction differs by approximately "
            f"{direction_degrees:.0f} {direction_unit} "
            "from your requested direction."
        ),
    ]

    if request.women_only:
        explanations.append(
            "This is a women-only ride matching your stated preference."
        )

    explanations.append(ROUTE_ESTIMATION_NOTE)
    return explanations


def _build_match(
    ride: Ride,
    request: RideMatchRequest,
    pickup_distance_km: float,
    destination_distance_km: float,
    route_compatibility: RouteCompatibility,
    time_compatibility: TimeCompatibility,
) -> RideMatchRead:
    proximity_score = proximity_compatibility(
        pickup_distance_km,
        destination_distance_km,
    )
    preference_score = preference_compatibility(
        ride.women_only,
        request.women_only,
    )
    score = weighted_compatibility(
        route_score=route_compatibility.score,
        time_score=time_compatibility.score,
        proximity_score=proximity_score,
        preference_score=preference_score,
    )

    return RideMatchRead(
        ride_id=ride.id,
        driver=RideDriverRead.model_validate(ride.driver),
        origin_name=ride.origin_name,
        origin_latitude=ride.origin_latitude,
        origin_longitude=ride.origin_longitude,
        destination_name=ride.destination_name,
        destination_latitude=ride.destination_latitude,
        destination_longitude=ride.destination_longitude,
        departure_time=ride.departure_time,
        available_seats=effective_available_seats(ride),
        price_per_seat=ride.price_per_seat,
        vehicle_make=ride.vehicle_make,
        vehicle_type=ride.vehicle_type,
        vehicle_plate=ride.vehicle_plate,
        women_only=ride.women_only,
        status=ride.status,
        compatibility_score=round(score.final_score, 2),
        route_compatibility_score=round(score.route_score * 100.0, 2),
        time_compatibility_score=round(score.time_score * 100.0, 2),
        proximity_score=round(score.proximity_score * 100.0, 2),
        preference_score=round(score.preference_score * 100.0, 2),
        pickup_distance_km=round(pickup_distance_km, 3),
        destination_distance_km=round(destination_distance_km, 3),
        departure_time_difference_minutes=round(
            time_compatibility.difference_minutes,
            2,
        ),
        direction_difference_degrees=round(
            route_compatibility.direction_difference_degrees,
            1,
        ),
        explanations=_build_explanations(
            ride,
            request,
            pickup_distance_km,
            destination_distance_km,
            route_compatibility,
            time_compatibility,
        ),
        route_estimation_note=ROUTE_ESTIMATION_NOTE,
    )


def match_rides(
    db: Session,
    passenger: User,
    request: RideMatchRequest,
) -> RideMatchesResponse:
    """Return eligible rides ranked by compatibility for the authenticated user."""
    passenger_is_eligible = is_women_only_eligible(passenger)
    if request.women_only and not passenger_is_eligible:
        raise WomenOnlyEligibilityError

    candidates = _candidate_rides(db, passenger, request)
    matches: list[RideMatchRead] = []

    for ride in candidates:
        if not has_sufficient_seats(ride, request.seats_required):
            continue
        if ride.women_only and not passenger_is_eligible:
            continue
        if request.women_only and not ride.women_only:
            continue

        try:
            pickup_distance_km = haversine_km(
                request.pickup_latitude,
                request.pickup_longitude,
                ride.origin_latitude,
                ride.origin_longitude,
            )
            destination_distance_km = haversine_km(
                request.destination_latitude,
                request.destination_longitude,
                ride.destination_latitude,
                ride.destination_longitude,
            )

            if pickup_distance_km > settings.MATCHING_PICKUP_MAX_KM:
                continue
            if destination_distance_km > settings.MATCHING_DESTINATION_MAX_KM:
                continue

            route_compatibility = evaluate_route_compatibility(
                request.pickup_latitude,
                request.pickup_longitude,
                request.destination_latitude,
                request.destination_longitude,
                ride.origin_latitude,
                ride.origin_longitude,
                ride.destination_latitude,
                ride.destination_longitude,
            )
            if not route_compatibility.direction_compatible:
                continue

            time_compatibility = evaluate_time_compatibility(
                request.desired_departure_time,
                ride.departure_time,
                request.time_flexibility_minutes,
            )
            if not time_compatibility.within_window:
                continue
        except (InvalidCoordinateError, InvalidDepartureTimeError):
            continue

        matches.append(
            _build_match(
                ride,
                request,
                pickup_distance_km,
                destination_distance_km,
                route_compatibility,
                time_compatibility,
            )
        )

    matches.sort(
        key=lambda item: (
            -item.compatibility_score,
            item.departure_time,
            str(item.ride_id),
        )
    )

    search = MatchSearchSummary(
        pickup_name=request.pickup_name,
        pickup_latitude=request.pickup_latitude,
        pickup_longitude=request.pickup_longitude,
        destination_name=request.destination_name,
        destination_latitude=request.destination_latitude,
        destination_longitude=request.destination_longitude,
        desired_departure_time=request.desired_departure_time,
        time_flexibility_minutes=request.time_flexibility_minutes,
        seats_required=request.seats_required,
        women_only=request.women_only,
        women_only_eligible=passenger_is_eligible,
        eligibility_note=eligibility_note(passenger),
    )

    return RideMatchesResponse(
        matches=matches,
        total_matches=len(matches),
        candidates_evaluated=len(candidates),
        search=search,
    )
