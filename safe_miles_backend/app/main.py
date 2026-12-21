import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.database.connection import SessionLocal
from app.routers import (
    admin,
    auth,
    bookings,
    emergency_access,
    emergency_alerts,
    emergency_webhooks,
    health,
    notifications,
    preferences,
    ratings,
    rides,
    safety_reports,
    trip_locations,
    trips,
    trusted_contacts,
    users,
)
from app.services.emergency_delivery_service import retry_due_deliveries

API_V1_PREFIX = "/api/v1"
logger = logging.getLogger("safe_miles.retry")


def _run_retry_once() -> int:
    db = SessionLocal()
    try:
        return retry_due_deliveries(db)
    finally:
        db.close()


async def _retry_loop() -> None:
    while True:
        try:
            await asyncio.to_thread(_run_retry_once)
        except Exception:
            logger.exception("SOS delivery retry pass failed")
        await asyncio.sleep(max(settings.SOS_DELIVERY_RETRY_INTERVAL_SECONDS, 5))


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    retry_task: asyncio.Task[None] | None = None
    if settings.SOS_DELIVERY_RETRY_ENABLED and settings.SOS_DELIVERY_MODE in (
        "sandbox",
        "live",
    ):
        retry_task = asyncio.create_task(_retry_loop())
    try:
        yield
    finally:
        if retry_task is not None:
            retry_task.cancel()
            with suppress(asyncio.CancelledError):
                await retry_task


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.API_VERSION,
    debug=settings.DEBUG,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", settings.CSRF_HEADER_NAME],
)

app.include_router(health.router)
app.include_router(auth.router, prefix=API_V1_PREFIX)
app.include_router(users.router, prefix=API_V1_PREFIX)
app.include_router(rides.router, prefix=API_V1_PREFIX)
app.include_router(bookings.router, prefix=API_V1_PREFIX)
app.include_router(notifications.router, prefix=API_V1_PREFIX)
app.include_router(preferences.router, prefix=API_V1_PREFIX)
app.include_router(trips.router, prefix=API_V1_PREFIX)
app.include_router(trip_locations.router, prefix=API_V1_PREFIX)
app.include_router(trusted_contacts.router, prefix=API_V1_PREFIX)
app.include_router(emergency_alerts.router, prefix=API_V1_PREFIX)
app.include_router(emergency_access.router, prefix=API_V1_PREFIX)
app.include_router(emergency_webhooks.router, prefix=API_V1_PREFIX)
app.include_router(ratings.router, prefix=API_V1_PREFIX)
app.include_router(safety_reports.router, prefix=API_V1_PREFIX)
app.include_router(admin.router, prefix=API_V1_PREFIX)


@app.get("/", tags=["root"])
def read_root() -> dict[str, str]:
    """Service metadata endpoint."""
    return {
        "name": settings.PROJECT_NAME,
        "version": settings.API_VERSION,
        "status": "running",
        "docs": "/docs",
        "health": "/health",
        "api": API_V1_PREFIX,
    }
