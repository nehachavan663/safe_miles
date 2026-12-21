import uuid

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import hash_password, validate_password_strength, verify_password
from app.models.user import User
from app.schemas.user import UserRegister, UserUpdate, normalize_email


class AuthServiceError(Exception):
    """Base class for expected authentication service failures."""


class EmailAlreadyExistsError(AuthServiceError):
    pass


class UsernameAlreadyExistsError(AuthServiceError):
    pass


class PhoneAlreadyExistsError(AuthServiceError):
    pass


class InvalidCredentialsError(AuthServiceError):
    pass


class InactiveAccountError(AuthServiceError):
    pass


class InvalidCurrentPasswordError(AuthServiceError):
    pass


class PasswordUnchangedError(AuthServiceError):
    pass


def get_user_by_id(db: Session, user_id: uuid.UUID) -> User | None:
    return db.get(User, user_id)


def get_user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email.strip().lower()))


def get_user_by_username(db: Session, username: str) -> User | None:
    return db.scalar(select(User).where(User.username == username.strip().lower()))


def get_user_by_phone(db: Session, phone: str) -> User | None:
    return db.scalar(select(User).where(User.phone == phone))


def register_user(db: Session, payload: UserRegister) -> User:
    """Create a user account after duplicate checks and Argon2 hashing."""
    if get_user_by_email(db, payload.email) is not None:
        raise EmailAlreadyExistsError

    if get_user_by_username(db, payload.username) is not None:
        raise UsernameAlreadyExistsError

    user = User(
        full_name=payload.full_name,
        username=payload.username,
        email=payload.email,
        password_hash=hash_password(payload.password),
        gender=payload.gender,
        is_active=True,
    )

    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if get_user_by_email(db, payload.email) is not None:
            raise EmailAlreadyExistsError from exc
        if get_user_by_username(db, payload.username) is not None:
            raise UsernameAlreadyExistsError from exc
        raise AuthServiceError("Unable to create account.") from exc

    db.refresh(user)
    return user


def authenticate_user(db: Session, email: str, password: str) -> User:
    """Return the user when credentials are valid, otherwise raise."""
    user = get_user_by_email(db, email)

    if user is None or not verify_password(password, user.password_hash):
        raise InvalidCredentialsError

    if not user.is_active:
        raise InactiveAccountError

    return user


def update_user_profile(
    db: Session,
    user: User,
    payload: UserUpdate,
) -> User:
    """Apply editable profile changes, enforcing username uniqueness."""
    if payload.username is not None and payload.username != user.username:
        existing = get_user_by_username(db, payload.username)
        if existing is not None and existing.id != user.id:
            raise UsernameAlreadyExistsError
        user.username = payload.username

    if payload.full_name is not None:
        user.full_name = payload.full_name

    provided_fields = payload.model_fields_set

    if "phone" in provided_fields:
        phone = payload.phone
        if phone is not None:
            existing_phone = get_user_by_phone(db, phone)
            if existing_phone is not None and existing_phone.id != user.id:
                raise PhoneAlreadyExistsError
        user.phone = phone

    if "gender" in provided_fields:
        user.gender = payload.gender

    if "date_of_birth" in provided_fields:
        user.date_of_birth = payload.date_of_birth

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if payload.username is not None:
            existing = get_user_by_username(db, payload.username)
            if existing is not None and existing.id != user.id:
                raise UsernameAlreadyExistsError from exc
        if payload.phone is not None:
            existing_phone = get_user_by_phone(db, payload.phone)
            if existing_phone is not None and existing_phone.id != user.id:
                raise PhoneAlreadyExistsError from exc
        raise AuthServiceError("Unable to update profile.") from exc

    db.refresh(user)
    return user


def change_email(db: Session, user: User, new_email: str, current_password: str) -> User:
    """Change an email address after re-authenticating and checking uniqueness."""
    if not verify_password(current_password, user.password_hash):
        raise InvalidCurrentPasswordError

    normalized = normalize_email(new_email)
    if normalized != user.email:
        existing = get_user_by_email(db, normalized)
        if existing is not None and existing.id != user.id:
            raise EmailAlreadyExistsError
        user.email = normalized

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        existing = get_user_by_email(db, normalized)
        if existing is not None and existing.id != user.id:
            raise EmailAlreadyExistsError from exc
        raise AuthServiceError("Unable to update email.") from exc

    db.refresh(user)
    return user


def change_password(
    db: Session,
    user: User,
    current_password: str,
    new_password: str,
) -> User:
    """Replace a password after verifying the current one and enforcing policy."""
    if not verify_password(current_password, user.password_hash):
        raise InvalidCurrentPasswordError
    if verify_password(new_password, user.password_hash):
        raise PasswordUnchangedError

    validate_password_strength(new_password)
    user.password_hash = hash_password(new_password)
    db.commit()
    db.refresh(user)
    return user
