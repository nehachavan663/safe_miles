from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.dependencies import require_women_only_platform_access
from app.routers import (
    admin,
    auth,
    bookings,
    emergency_alerts,
    health,
    notifications,
    ratings,
    rides,
    safety_reports,
    trip_locations,
    trips,
    trusted_contacts,
    users,
)

API_V1_PREFIX = "/api/v1"
WOMEN_ONLY_ACCESS_DEPENDENCIES = [Depends(require_women_only_platform_access)]

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.API_VERSION,
    debug=settings.DEBUG,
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
app.include_router(
    rides.router, prefix=API_V1_PREFIX, dependencies=WOMEN_ONLY_ACCESS_DEPENDENCIES
)
app.include_router(
    bookings.router,
    prefix=API_V1_PREFIX,
    dependencies=WOMEN_ONLY_ACCESS_DEPENDENCIES,
)
app.include_router(
    notifications.router,
    prefix=API_V1_PREFIX,
    dependencies=WOMEN_ONLY_ACCESS_DEPENDENCIES,
)
app.include_router(
    trips.router, prefix=API_V1_PREFIX, dependencies=WOMEN_ONLY_ACCESS_DEPENDENCIES
)
app.include_router(
    trip_locations.router,
    prefix=API_V1_PREFIX,
    dependencies=WOMEN_ONLY_ACCESS_DEPENDENCIES,
)
app.include_router(
    trusted_contacts.router,
    prefix=API_V1_PREFIX,
    dependencies=WOMEN_ONLY_ACCESS_DEPENDENCIES,
)
app.include_router(
    emergency_alerts.router,
    prefix=API_V1_PREFIX,
    dependencies=WOMEN_ONLY_ACCESS_DEPENDENCIES,
)
app.include_router(
    ratings.router, prefix=API_V1_PREFIX, dependencies=WOMEN_ONLY_ACCESS_DEPENDENCIES
)
app.include_router(
    safety_reports.router,
    prefix=API_V1_PREFIX,
    dependencies=WOMEN_ONLY_ACCESS_DEPENDENCIES,
)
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
