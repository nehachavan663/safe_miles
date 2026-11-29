import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import func, select

from app.database.connection import SessionLocal
from app.models.booking import Booking
from app.models.enums import BookingStatus, RideStatus, UserRole
from app.models.notification import Notification
from app.models.ride import Ride
from app.models.user import User
from app.services.trip_service import (
    InvalidTripStateError,
    complete_trip,
    start_trip,
)


def _build_trip():
    session = SessionLocal()
    suffix = uuid.uuid4().hex[:10]
    try:
        driver = User(
            email=f"trip-conc-driver-{suffix}@example.com",
            username=f"tcd{suffix}"[:30],
            password_hash="unused",
            full_name="Trip Concurrency Driver",
            gender="woman",
            role=UserRole.DRIVER,
        )
        passenger = User(
            email=f"trip-conc-passenger-{suffix}@example.com",
            username=f"tcp{suffix}"[:30],
            password_hash="unused",
            full_name="Trip Concurrency Passenger",
            gender="woman",
        )
        session.add_all([driver, passenger])
        session.flush()

        ride = Ride(
            driver_id=driver.id,
            origin_name="Trip Concurrency Origin",
            origin_latitude=Decimal("12.971600"),
            origin_longitude=Decimal("77.594600"),
            destination_name="Trip Concurrency Destination",
            destination_latitude=Decimal("13.082700"),
            destination_longitude=Decimal("77.587100"),
            departure_time=datetime.now(timezone.utc) + timedelta(minutes=10),
            available_seats=2,
            capacity_seats=3,
            price_per_seat=Decimal("25.00"),
            women_only=False,
            status=RideStatus.SCHEDULED,
        )
        session.add(ride)
        session.flush()

        session.add(
            Booking(
                ride_id=ride.id,
                passenger_id=passenger.id,
                seats_booked=1,
                total_price=Decimal("25.00"),
                status=BookingStatus.CONFIRMED,
            )
        )
        session.commit()
        return ride.id, driver.id, passenger.id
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


def _start_in_thread(
    ride_id: uuid.UUID, driver_id: uuid.UUID, barrier: threading.Barrier
) -> str:
    session = SessionLocal()
    try:
        barrier.wait(timeout=10)
        driver = session.get(User, driver_id)
        assert driver is not None
        start_trip(session, ride_id, driver)
        return "started"
    except InvalidTripStateError:
        return "invalid"
    except Exception as exc:
        return type(exc).__name__
    finally:
        session.close()


def _complete_in_thread(
    ride_id: uuid.UUID, driver_id: uuid.UUID, barrier: threading.Barrier
) -> str:
    session = SessionLocal()
    try:
        barrier.wait(timeout=10)
        driver = session.get(User, driver_id)
        assert driver is not None
        complete_trip(session, ride_id, driver)
        return "completed"
    except InvalidTripStateError:
        return "invalid"
    except Exception as exc:
        return type(exc).__name__
    finally:
        session.close()


def _notification_count(
    session, user_id: uuid.UUID, notification_type: str
) -> int:
    return session.scalar(
        select(func.count())
        .select_from(Notification)
        .where(
            Notification.user_id == user_id,
            Notification.type == notification_type,
        )
    ) or 0


def test_concurrent_start_and_complete_are_idempotent() -> None:
    ride_id, driver_id, passenger_id = _build_trip()
    try:
        barrier = threading.Barrier(2)
        with ThreadPoolExecutor(max_workers=2) as pool:
            start_results = list(
                pool.map(
                    lambda _: _start_in_thread(ride_id, driver_id, barrier),
                    range(2),
                )
            )
        assert sorted(start_results) == ["invalid", "started"]

        session = SessionLocal()
        try:
            ride = session.get(Ride, ride_id)
            assert ride is not None
            assert ride.status == RideStatus.IN_PROGRESS
            assert ride.started_at is not None
            for user_id in (driver_id, passenger_id):
                assert _notification_count(session, user_id, "trip_started") == 1
                assert _notification_count(session, user_id, "trip_completed") == 0
        finally:
            session.close()

        barrier = threading.Barrier(2)
        with ThreadPoolExecutor(max_workers=2) as pool:
            complete_results = list(
                pool.map(
                    lambda _: _complete_in_thread(ride_id, driver_id, barrier),
                    range(2),
                )
            )
        assert sorted(complete_results) == ["completed", "invalid"]

        session = SessionLocal()
        try:
            ride = session.get(Ride, ride_id)
            assert ride is not None
            assert ride.status == RideStatus.COMPLETED
            assert ride.completed_at is not None
            booking = session.scalar(
                select(Booking).where(Booking.ride_id == ride_id)
            )
            assert booking is not None
            assert booking.status == BookingStatus.COMPLETED
            for user_id in (driver_id, passenger_id):
                assert _notification_count(session, user_id, "trip_started") == 1
                assert _notification_count(session, user_id, "trip_completed") == 1
        finally:
            session.close()
    finally:
        _cleanup(ride_id, [driver_id, passenger_id])
