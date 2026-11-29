import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.trusted_contact import TrustedContact
from app.models.user import User
from app.schemas.safety import TrustedContactCreate, TrustedContactUpdate


class TrustedContactNotFoundError(Exception):
    pass


def _contact_query(user: User):
    return select(TrustedContact).where(TrustedContact.user_id == user.id)


def list_contacts(db: Session, user: User) -> list[TrustedContact]:
    query = (
        _contact_query(user)
        .order_by(TrustedContact.is_primary.desc(), TrustedContact.created_at.desc())
    )
    return list(db.scalars(query).all())


def get_contact(db: Session, user: User, contact_id: uuid.UUID) -> TrustedContact:
    contact = db.scalar(_contact_query(user).where(TrustedContact.id == contact_id))
    if contact is None:
        raise TrustedContactNotFoundError
    return contact


def _clear_primary(db: Session, user: User, exclude_id: uuid.UUID | None = None) -> None:
    contacts = db.scalars(_contact_query(user)).all()
    for contact in contacts:
        if exclude_id is not None and contact.id == exclude_id:
            continue
        contact.is_primary = False


def create_contact(
    db: Session, user: User, payload: TrustedContactCreate
) -> TrustedContact:
    values = payload.model_dump()
    values["relationship_type"] = values.pop("relationship")
    if values.get("is_primary"):
        _clear_primary(db, user)
    contact = TrustedContact(user_id=user.id, **values)
    db.add(contact)
    db.commit()
    db.refresh(contact)
    return contact


def update_contact(
    db: Session,
    user: User,
    contact_id: uuid.UUID,
    payload: TrustedContactUpdate,
) -> TrustedContact:
    contact = get_contact(db, user, contact_id)
    values = payload.model_dump(exclude_unset=True)
    if "relationship" in values:
        values["relationship_type"] = values.pop("relationship")
    if values.get("is_primary") is True:
        _clear_primary(db, user, exclude_id=contact.id)
    for field, value in values.items():
        setattr(contact, field, value)
    db.commit()
    db.refresh(contact)
    return contact


def delete_contact(db: Session, user: User, contact_id: uuid.UUID) -> None:
    contact = get_contact(db, user, contact_id)
    db.delete(contact)
    db.commit()
