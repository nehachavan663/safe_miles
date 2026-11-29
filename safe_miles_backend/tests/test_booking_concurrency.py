import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select

from app.database.connection import SessionLocal
from app.models.booking import Booking
from app.models.enums import RideRequestStatus, RideStatus, UserRole
from app.models.ride import Ride
from app.models.ride_request import RideRequest
from app.models.user import User
from app.schemas.booking import JoinRequestCreate
from app.services.booking_service import (
    DuplicateJoinRequestError,
    InsufficientSeatsError,
    create_join_request,
    decide_request,
)
from app.services.seat_service import committed_seat_total


def _build_ride(capacity: int = 3):
    session = SessionLocal()
    suffix = uuid.uuid4().hex[:10]
    try:
        driver = User(
            email=f"conc-driver-{suffix}@example.com",
            username=f"cd{suffix}"[:30],
            password_hash="unused",
            full_name="Concurrency Driver",
            gender="woman",
            role=UserRole.DRIVER,
        )
        first = User(
            email=f"conc-first-{suffix}@example.com",
            username=f"cf{suffix}"[:30],
            password_hash="unused",
            full_name="First Passenger",
            gender="woman",
        )
        second = User(
            email=f"conc-second-{suffix}@example.com",
            username=f"cs{suffix}"[:30],
            password_hash="unused",
            full_name="Second Passenger",
            gender="woman",
        )
        session.add_all([driver, first, second])
        session.flush()

        ride = Ride(
            driver_id=driver.id,
            origin_name="Concurrency Origin",
            origin_latitude=Decimal("12.971600"),
            origin_longitude=Decimal("77.594600"),
            destination_name="Concurrency Destination",
            destination_latitude=Decimal("13.082700"),
            destination_longitude=Decimal("77.587100"),
            departure_time=datetime.now(timezone.utc) + timedelta(days=1),
            available_seats=capacity,
            capacity_seats=capacity,
            price_per_seat=Decimal("25.00"),
            women_only=False,
            status=RideStatus.SCHEDULED,
        )
        session.add(ride)
        session.commit()
        return ride.id, driver.id, first.id, second.id
    finally:
        session.close()


def _add_request(ride_id: uuid.UUID, passenger_id: uuid.UUID, seats: int) -> uuid.UUID:
    session = SessionLocal()
    try:
        ride = session.get(Ride, ride_id)
        assert ride is not None
        request = RideRequest(
            passenger_id=passenger_id,
            ride_id=ride_id,
            pickup_name=ride.origin_name,
            pickup_latitude=ride.origin_latitude,
            pickup_longitude=ride.origin_longitude,
            dropoff_name=ride.destination_name,
            dropoff_latitude=ride.destination_latitude,
            dropoff_longitude=ride.destination_longitude,
            desired_departure_time=ride.departure_time,
            seats_requested=seats,
            status=RideRequestStatus.PENDING,
        )
        session.add(request)
        session.commit()
        return request.id
    finally:
        session.close()


def _cleanup(ride_id: uuid.UUID, user_ids: list[uuid.UUID]) -> None:
    session = SessionLocal()
    try:
        ride = session.get(Ride, ride_id)
        if ride is not None:
            session.delete(ride)
            session.flush()
        for user_id in user_ids:
            user = session.get(User, user_id)
            if user is not None:
                session.delete(user)
        session.commit()
    finally:
        session.close()


def _approve_in_thread(
    request_id: uuid.UUID, driver_id: uuid.UUID, barrier: threading.Barrier
) -> str:
    session = SessionLocal()
    try:
        barrier.wait(timeout=10)
        driver = session.get(User, driver_id)
        assert driver is not None
        decide_request(session, driver, request_id, True)
        return "approved"
    except InsufficientSeatsError:
        return "insufficient"
    except Exception as exc:
        return type(exc).__name__
    finally:
        session.close()


def test_concurrent_approvals_cannot_overbook() -> None:
    ride_id, driver_id, first_id, second_id = _build_ride(capacity=3)
    try:
        first_request = _add_request(ride_id, first_id, 2)
        second_request = _add_request(ride_id, second_id, 2)
        barrier = threading.Barrier(2)
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(
                pool.map(
                    lambda request_id: _approve_in_thread(
                        request_id, driver_id, barrier
                    ),
                    [first_request, second_request],
                )
            )

        assert sorted(results) == ["approved", "insufficient"]
        session = SessionLocal()
        try:
            bookings = list(
                session.scalars(
                    select(Booking).where(Booking.ride_id == ride_id)
                ).all()
            )
            assert len(bookings) == 1
            assert committed_seat_total(session, ride_id) == 2
            ride = session.get(Ride, ride_id)
            assert ride is not None
            assert ride.available_seats == 1
        finally:
            session.close()
    finally:
        _cleanup(ride_id, [driver_id, first_id, second_id])


def _request_in_thread(
    ride_id: uuid.UUID, passenger_id: uuid.UUID, barrier: threading.Barrier
) -> str:
    session = SessionLocal()
    try:
        barrier.wait(timeout=10)
        passenger = session.get(User, passenger_id)
        assert passenger is not None
        create_join_request(
            session,
            passenger,
            JoinRequestCreate(ride_id=ride_id, seats_requested=1),
        )
        return "created"
    except DuplicateJoinRequestError:
        return "duplicate"
    except Exception as exc:
        return type(exc).__name__
    finally:
        session.close()


def test_concurrent_duplicate_requests_create_one_pending_request() -> None:
    ride_id, driver_id, first_id, second_id = _build_ride(capacity=3)
    try:
        barrier = threading.Barrier(2)
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(
                pool.map(
                    lambda _: _request_in_thread(ride_id, first_id, barrier),
                    range(2),
                )
            )

        assert sorted(results) == ["created", "duplicate"]
        session = SessionLocal()
        try:
            requests = list(
                session.scalars(
                    select(RideRequest).where(
                        RideRequest.ride_id == ride_id,
                        RideRequest.passenger_id == first_id,
                    )
                ).all()
            )
            assert len(requests) == 1
            assert requests[0].status == RideRequestStatus.PENDING
        finally:
            session.close()
    finally:
        _cleanup(ride_id, [driver_id, first_id, second_id])
