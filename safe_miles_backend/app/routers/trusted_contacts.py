import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import CurrentUser, MutationUser
from app.database.connection import get_db
from app.schemas.safety import (
    TrustedContactCreate,
    TrustedContactRead,
    TrustedContactUpdate,
)
from app.services.trusted_contact_service import (
    TrustedContactNotFoundError,
    create_contact,
    delete_contact,
    get_contact,
    list_contacts,
    update_contact,
)

router = APIRouter(prefix="/trusted-contacts", tags=["trusted-contacts"])

DbSession = Annotated[Session, Depends(get_db)]


def _contact_or_404(error: TrustedContactNotFoundError):
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND, detail="Trusted contact not found."
    ) from error


@router.get("", response_model=list[TrustedContactRead])
def list_trusted_contacts(
    current_user: CurrentUser,
    db: DbSession,
) -> list[TrustedContactRead]:
    items = list_contacts(db, current_user)
    return [TrustedContactRead.model_validate(item) for item in items]


@router.post(
    "", response_model=TrustedContactRead, status_code=status.HTTP_201_CREATED
)
def create_trusted_contact(
    payload: TrustedContactCreate,
    current_user: MutationUser,
    db: DbSession,
) -> TrustedContactRead:
    contact = create_contact(db, current_user, payload)
    return TrustedContactRead.model_validate(contact)


@router.get("/{contact_id}", response_model=TrustedContactRead)
def get_trusted_contact(
    contact_id: uuid.UUID,
    current_user: CurrentUser,
    db: DbSession,
) -> TrustedContactRead:
    try:
        contact = get_contact(db, current_user, contact_id)
    except TrustedContactNotFoundError as exc:
        _contact_or_404(exc)
    return TrustedContactRead.model_validate(contact)


@router.put("/{contact_id}", response_model=TrustedContactRead)
def update_trusted_contact(
    contact_id: uuid.UUID,
    payload: TrustedContactUpdate,
    current_user: MutationUser,
    db: DbSession,
) -> TrustedContactRead:
    try:
        contact = update_contact(db, current_user, contact_id, payload)
    except TrustedContactNotFoundError as exc:
        _contact_or_404(exc)
    return TrustedContactRead.model_validate(contact)


@router.delete("/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_trusted_contact(
    contact_id: uuid.UUID,
    current_user: MutationUser,
    db: DbSession,
) -> None:
    try:
        delete_contact(db, current_user, contact_id)
    except TrustedContactNotFoundError as exc:
        _contact_or_404(exc)
