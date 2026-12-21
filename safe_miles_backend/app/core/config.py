from functools import lru_cache
from typing import Literal

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    PROJECT_NAME: str = "Safe Miles API"
    API_VERSION: str = "0.2.0"
    DEBUG: bool = False

    DATABASE_URL: str
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    AUTH_COOKIE_NAME: str = "safe_miles_access_token"
    CSRF_COOKIE_NAME: str = "safe_miles_csrf"
    CSRF_HEADER_NAME: str = "X-CSRF-Token"
    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: str = "lax"
    COOKIE_DOMAIN: str | None = None

    BACKEND_CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Smart ride matching thresholds and weights. These defaults are initial
    # values and can be overridden through environment variables.
    MATCHING_PICKUP_MAX_KM: float = 5.0
    MATCHING_DESTINATION_MAX_KM: float = 5.0
    MATCHING_NEARBY_PICKUP_MAX_KM: float = 8.0
    MATCHING_NEARBY_DESTINATION_MAX_KM: float = 8.0
    MATCHING_MAX_DIRECTION_DEVIATION_DEGREES: float = 90.0
    MATCHING_MAX_TIME_FLEXIBILITY_MINUTES: int = 180
    MATCHING_WEIGHT_ROUTE: float = 0.40
    MATCHING_WEIGHT_PROXIMITY: float = 0.25
    MATCHING_WEIGHT_TIME: float = 0.20
    MATCHING_WEIGHT_SEATS: float = 0.10
    MATCHING_WEIGHT_TRUST: float = 0.05
    MATCHING_WEIGHT_PREFERENCE: float = 0.0

    TRIP_START_WINDOW_MINUTES: int = 30

    SOS_DELIVERY_MODE: Literal["disabled", "mock", "sandbox", "live"] = "disabled"
    SOS_SMS_PROVIDER: Literal["msg91", "mock"] = "msg91"
    SOS_EMAIL_PROVIDER: Literal["resend", "sendliberty", "mock"] = "resend"
    SOS_SMS_ENABLED: bool = False
    SOS_EMAIL_ENABLED: bool = False
    SOS_HTTP_TIMEOUT_SECONDS: float = 5.0
    SOS_RATE_LIMIT_PER_MINUTE: int = 30
    SOS_LOCATION_STALE_MINUTES: int = 10

    MSG91_AUTH_KEY: str | None = None
    MSG91_SENDER_ID: str | None = None
    MSG91_TEMPLATE_ID: str | None = None

    RESEND_API_KEY: str | None = None
    RESEND_FROM_EMAIL: str | None = Field(
        default=None,
        validation_alias=AliasChoices("RESEND_FROM_EMAIL", "SOS_FROM_EMAIL"),
    )
    RESEND_WEBHOOK_SECRET: str | None = None

    SENDLIBERTY_API_KEY: str | None = None
    SENDLIBERTY_FROM_EMAIL: str | None = None

    EMERGENCY_PORTAL_BASE_URL: str = "http://localhost:5173"
    EMERGENCY_TOKEN_EXPIRE_HOURS: int = 1

    SOS_WEBHOOK_SECRET: str | None = None

    SOS_DELIVERY_MAX_ATTEMPTS: int = 3
    SOS_DELIVERY_RETRY_BASE_SECONDS: int = 30
    SOS_DELIVERY_RETRY_MAX_SECONDS: int = 600
    SOS_DELIVERY_RETRY_INTERVAL_SECONDS: int = 30
    # When true, a lightweight background task retries due deliveries. It is
    # opt-in so development and test runs never make unexpected network calls.
    SOS_DELIVERY_RETRY_ENABLED: bool = False

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.BACKEND_CORS_ORIGINS.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
