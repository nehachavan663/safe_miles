from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.algorithms.compatibility import (
    driver_trust_compatibility,
    preference_compatibility,
    proximity_compatibility,
    seat_availability_compatibility,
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
    RideMatchesResponse,
    RideMatchRead,
    RideMatchRequest,
)
from app.schemas.ride import RideDriverRead
from app.services.driver_stats_service import DriverStats, get_driver_stats
from app.services.seat_service import committed_seat_totals

ROUTE_ESTIMATION_NOTE = (
    "Route compatibility is estimated from endpoint coordinates; actual "
    "road-route overlap, road distance and travel time have not been verified."
)


def effective_available_seats(ride: Ride) -> int:
    """Return the ride's currently advertised available seats."""
    return max(int(ride.available_seats), 0)


def has_sufficient_seats(ride: Ride, seats_requested: int) -> bool:
    """Return whether the ride can accommodate the requested seat count."""
    if seats_requested < 1:
        raise ValueError("Seats requested must be a positive integer.")
    return effective_available_seats(ride) >= seats_requested


def _calculated_available_seats(ride: Ride, committed_seats: int) -> int:
    capacity = int(ride.capacity_seats or ride.available_seats or 0)
    return max(capacity - committed_seats, 0)


def _candidate_rides(
    db: Session,
    passenger: User,
    request: RideMatchRequest,
) -> list[Ride]:
    desired_departure = ensure_timezone_aware(request.desired_departure_time)
    window_start = desired_departure - timedelta(minutes=request.time_flexibility_minutes)
    window_end = desired_departure + timedelta(minutes=request.time_flexibility_minutes)

    query = (
        select(Ride)
        .options(joinedload(Ride.driver))
        .where(
            Ride.status == RideStatus.SCHEDULED,
            Ride.departure_time > datetime.now(UTC),
            Ride.departure_time >= window_start,
            Ride.departure_time <= window_end,
            Ride.driver_id != passenger.id,
            Ride.available_seats >= request.seats_required,
            Ride.capacity_seats >= request.seats_required,
        )
    )

    if request.women_only:
        query = query.where(Ride.women_only.is_(True))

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
    return f"Departure is {difference:.0f} minutes {direction} your preferred time."


def _format_trust_explanations(stats: DriverStats) -> list[str]:
    explanations: list[str] = []
    if stats.average_rating is not None and stats.rating_count > 0:
        review_unit = "review" if stats.rating_count == 1 else "reviews"
        explanations.append(
            f"Driver has a {stats.average_rating:.1f} average rating from "
            f"{stats.rating_count} {review_unit}."
        )
    else:
        explanations.append("Driver has not received ratings yet.")

    if stats.completed_trips > 0:
        trip_unit = "trip" if stats.completed_trips == 1 else "trips"
        explanations.append(f"Driver has completed {stats.completed_trips} {trip_unit}.")
    return explanations


def _build_explanations(
    ride: Ride,
    request: RideMatchRequest,
    pickup_distance_km: float,
    destination_distance_km: float,
    available_seats: int,
    route_compatibility: RouteCompatibility,
    time_compatibility: TimeCompatibility,
    driver_stats: DriverStats,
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
        (f"{available_seats} seats are available, and you requested {request.seats_required}."),
        (
            "Travel direction differs by approximately "
            f"{direction_degrees:.0f} {direction_unit} "
            "from your requested direction."
        ),
    ]

    explanations.extend(_format_trust_explanations(driver_stats))

    if request.women_only:
        explanations.append("This is a women-only preference ride matching your stated filter.")

    explanations.append(ROUTE_ESTIMATION_NOTE)
    return explanations


def _build_match(
    ride: Ride,
    request: RideMatchRequest,
    pickup_distance_km: float,
    destination_distance_km: float,
    available_seats: int,
    route_compatibility: RouteCompatibility,
    time_compatibility: TimeCompatibility,
    driver_stats: DriverStats,
) -> RideMatchRead:
    proximity_score = proximity_compatibility(
        pickup_distance_km,
        destination_distance_km,
    )
    preference_score = preference_compatibility(
        ride.women_only,
        request.women_only,
    )
    seat_score = seat_availability_compatibility(
        available_seats,
        int(ride.capacity_seats or available_seats),
    )
    trust_score = driver_trust_compatibility(
        driver_stats.average_rating,
        driver_stats.rating_count,
        driver_stats.completed_trips,
    )
    score = weighted_compatibility(
        route_score=route_compatibility.score,
        time_score=time_compatibility.score,
        proximity_score=proximity_score,
        preference_score=preference_score,
        seat_score=seat_score,
        trust_score=trust_score,
    )

    driver = RideDriverRead.model_validate(ride.driver).model_copy(
        update={
            "average_rating": driver_stats.average_rating,
            "rating_count": driver_stats.rating_count,
            "completed_trips": driver_stats.completed_trips,
        }
    )

    return RideMatchRead(
        ride_id=ride.id,
        driver=driver,
        origin_name=ride.origin_name,
        origin_latitude=ride.origin_latitude,
        origin_longitude=ride.origin_longitude,
        destination_name=ride.destination_name,
        destination_latitude=ride.destination_latitude,
        destination_longitude=ride.destination_longitude,
        departure_time=ride.departure_time,
        available_seats=available_seats,
        price_per_seat=ride.price_per_seat,
        total_price=ride.total_price,
        vehicle_make=ride.vehicle_make,
        vehicle_type=ride.vehicle_type,
        vehicle_plate=ride.vehicle_plate,
        women_only=ride.women_only,
        status=ride.status,
        match_rank=0,
        compatibility_score=round(score.final_score, 2),
        route_compatibility_score=round(score.route_score * 100.0, 2),
        time_compatibility_score=round(score.time_score * 100.0, 2),
        proximity_score=round(score.proximity_score * 100.0, 2),
        seat_compatibility_score=round(score.seat_score * 100.0, 2),
        trust_score=round(score.trust_score * 100.0, 2),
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
            available_seats,
            route_compatibility,
            time_compatibility,
            driver_stats,
        ),
        route_estimation_note=ROUTE_ESTIMATION_NOTE,
    )


def match_rides(
    db: Session,
    passenger: User,
    request: RideMatchRequest,
) -> RideMatchesResponse:
    """Return rides ranked by compatibility for the authenticated user."""
    candidates = _candidate_rides(db, passenger, request)
    committed_seats = committed_seat_totals(
        db,
        (ride.id for ride in candidates),
    )
    driver_stats = get_driver_stats(
        db,
        (ride.driver_id for ride in candidates),
    )
    matches: list[RideMatchRead] = []

    for ride in candidates:
        available_seats = _calculated_available_seats(
            ride,
            committed_seats.get(ride.id, 0),
        )
        if available_seats < request.seats_required:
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
                available_seats,
                route_compatibility,
                time_compatibility,
                driver_stats.get(
                    ride.driver_id,
                    DriverStats(
                        average_rating=None,
                        rating_count=0,
                        completed_trips=0,
                    ),
                ),
            )
        )

    matches.sort(
        key=lambda item: (
            -item.compatibility_score,
            item.departure_time,
            str(item.ride_id),
        )
    )
    ranked_matches = [
        match.model_copy(update={"match_rank": index})
        for index, match in enumerate(matches, start=1)
    ]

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
        women_only_eligible=True,
        eligibility_note=None,
    )

    return RideMatchesResponse(
        matches=ranked_matches,
        total_matches=len(ranked_matches),
        candidates_evaluated=len(candidates),
        search=search,
    )
