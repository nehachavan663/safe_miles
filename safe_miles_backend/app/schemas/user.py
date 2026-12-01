import re
import uuid
from datetime import date, datetime

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    field_validator,
    model_validator,
)

from app.core.security import validate_password_strength
from app.models.enums import UserRole

USERNAME_PATTERN = re.compile(r"^[a-z0-9_.]{3,30}$")
PHONE_PATTERN = re.compile(r"^\+?[0-9]{7,20}$")
GENDERS = {"woman", "man", "non_binary", "prefer_not_to_say"}
REGISTRATION_GENDERS = frozenset({"woman", "man", "prefer_not_to_say"})


def normalize_email(value: str) -> str:
    return value.strip().lower()


def normalize_username(value: str) -> str:
    return value.strip().lower()


def normalize_full_name(value: str) -> str:
    return " ".join(value.split())


def normalize_phone(value: str) -> str:
    digits = re.sub(r"[\s().-]", "", value.strip())
    return digits


def normalize_gender(value: str) -> str:
    return value.strip().lower()


class UserRegister(BaseModel):
    """Payload for creating a new account."""

    full_name: str = Field(min_length=2, max_length=120)
    username: str = Field(min_length=3, max_length=30)
    email: EmailStr = Field(max_length=255)
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)
    gender: str = Field(min_length=1, max_length=30)
    accept_terms: bool

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: str) -> str:
        normalized = normalize_full_name(value)
        if len(normalized) < 2:
            raise ValueError("Full name must be at least 2 characters long.")
        if not re.search(r"[A-Za-z]", normalized):
            raise ValueError("Full name must contain at least one letter.")
        return normalized

    @field_validator("username")
    @classmethod
    def validate_username(cls, value: str) -> str:
        normalized = normalize_username(value)
        if not USERNAME_PATTERN.fullmatch(normalized):
            raise ValueError(
                "Username must be 3-30 characters and may contain only "
                "letters, numbers, underscores and periods."
            )
        return normalized

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: EmailStr) -> str:
        return normalize_email(str(value))

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        validate_password_strength(value)
        return value

    @field_validator("gender")
    @classmethod
    def validate_gender(cls, value: str) -> str:
        normalized = normalize_gender(value)
        if not normalized:
            raise ValueError("Gender is required.")
        if normalized not in REGISTRATION_GENDERS:
            raise ValueError(
                "Gender must be one of: woman, man, prefer_not_to_say."
            )
        return normalized

    @field_validator("accept_terms")
    @classmethod
    def validate_terms(cls, value: bool) -> bool:
        if not value:
            raise ValueError(
                "You must accept the Terms of Service and Privacy Policy."
            )
        return value

    @model_validator(mode="after")
    def passwords_match(self) -> "UserRegister":
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match.")
        return self


class UserLogin(BaseModel):
    email: EmailStr = Field(max_length=255)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: EmailStr) -> str:
        return normalize_email(str(value))


class UserUpdate(BaseModel):
    """Editable profile fields."""

    model_config = ConfigDict(extra="forbid")

    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    username: str | None = Field(default=None, min_length=3, max_length=30)
    phone: str | None = Field(default=None, max_length=20)
    gender: str | None = Field(default=None, max_length=30)
    date_of_birth: date | None = None

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = normalize_full_name(value)
        if len(normalized) < 2:
            raise ValueError("Full name must be at least 2 characters long.")
        if not re.search(r"[A-Za-z]", normalized):
            raise ValueError("Full name must contain at least one letter.")
        return normalized

    @field_validator("username")
    @classmethod
    def validate_username(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = normalize_username(value)
        if not USERNAME_PATTERN.fullmatch(normalized):
            raise ValueError(
                "Username must be 3-30 characters and may contain only "
                "letters, numbers, underscores and periods."
            )
        return normalized

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = normalize_phone(value)
        if not normalized:
            return None
        if not PHONE_PATTERN.fullmatch(normalized):
            raise ValueError(
                "Enter a valid phone number with 7-20 digits, optionally "
                "prefixed with +."
            )
        return normalized

    @field_validator("gender")
    @classmethod
    def validate_gender(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = normalize_gender(value)
        if not normalized:
            return None
        if normalized not in GENDERS:
            raise ValueError(
                "Gender must be one of: woman, man, non_binary, "
                "prefer_not_to_say."
            )
        return normalized

    @field_validator("date_of_birth")
    @classmethod
    def validate_date_of_birth(cls, value: date | None) -> date | None:
        if value is None:
            return None
        today = date.today()
        if value > today:
            raise ValueError("Date of birth cannot be in the future.")
        age = today.year - value.year - (
            (today.month, today.day) < (value.month, value.day)
        )
        if age < 18:
            raise ValueError("You must be at least 18 years old.")
        if age > 120:
            raise ValueError("Enter a valid date of birth.")
        return value


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    full_name: str
    username: str
    email: EmailStr
    phone: str | None
    gender: str | None
    date_of_birth: date | None
    role: UserRole
    is_active: bool
    created_at: datetime
    updated_at: datetime


class MessageResponse(BaseModel):
    message: str


class CsrfTokenResponse(BaseModel):
    csrf_token: str
