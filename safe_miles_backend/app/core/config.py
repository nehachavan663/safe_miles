from functools import lru_cache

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
    MATCHING_MAX_DIRECTION_DEVIATION_DEGREES: float = 90.0
    MATCHING_MAX_TIME_FLEXIBILITY_MINUTES: int = 180
    MATCHING_WEIGHT_ROUTE: float = 0.50
    MATCHING_WEIGHT_TIME: float = 0.25
    MATCHING_WEIGHT_PROXIMITY: float = 0.15
    MATCHING_WEIGHT_PREFERENCE: float = 0.10

    TRIP_START_WINDOW_MINUTES: int = 30

    @property
    def cors_origins(self) -> list[str]:
        return [
            origin.strip()
            for origin in self.BACKEND_CORS_ORIGINS.split(",")
            if origin.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
