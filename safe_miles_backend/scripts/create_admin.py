"""Provision a Safe Miles administrator account.

There is intentionally no public admin-registration endpoint. Run this script
on the server (or locally against the configured database) to create the first
administrator or to promote an existing account.

Examples:
    python scripts/create_admin.py --email admin@safemiles.example \
        --username safe.miles.admin --full-name "Safe Miles Admin"

    python scripts/create_admin.py --email existing@example.com --promote-only
"""

from __future__ import annotations

import argparse
import getpass
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select  # noqa: E402
from sqlalchemy.exc import IntegrityError  # noqa: E402

from app.core.security import hash_password, validate_password_strength  # noqa: E402
from app.database.connection import SessionLocal  # noqa: E402
from app.models.enums import UserRole  # noqa: E402
from app.models.user import User  # noqa: E402


def read_password(cli_password: str | None) -> str:
    if cli_password:
        password = cli_password
    else:
        password = getpass.getpass("Admin password: ")
        confirm = getpass.getpass("Confirm password: ")
        if password != confirm:
            raise SystemExit("Passwords do not match.")
    try:
        validate_password_strength(password)
    except ValueError as exc:
        raise SystemExit(str(exc)) from exc
    return password


def main() -> None:
    parser = argparse.ArgumentParser(description="Create or promote an admin")
    parser.add_argument("--email", required=True, help="Admin email address")
    parser.add_argument("--username", help="Username for a new account")
    parser.add_argument("--full-name", dest="full_name", help="Full name")
    parser.add_argument(
        "--password",
        help=(
            "Password for a new account. Prefer omitting this to be prompted "
            "securely instead of leaving it in shell history."
        ),
    )
    parser.add_argument(
        "--promote-only",
        action="store_true",
        help="Only promote an existing account; never create a new one.",
    )
    args = parser.parse_args()

    email = args.email.strip().lower()
    db = SessionLocal()
    try:
        existing = db.scalar(select(User).where(User.email == email))

        if existing is not None:
            existing.role = UserRole.ADMIN
            existing.is_active = True
            if args.password:
                existing.password_hash = hash_password(
                    read_password(args.password)
                )
            db.commit()
            print(f"Promoted existing account {email} to administrator.")
            return

        if args.promote_only:
            raise SystemExit(f"No account exists for {email}; cannot promote.")

        if not args.username or not args.full_name:
            raise SystemExit(
                "--username and --full-name are required when creating a "
                "new administrator."
            )

        password = read_password(args.password)
        admin = User(
            email=email,
            username=args.username.strip().lower(),
            full_name=" ".join(args.full_name.split()),
            password_hash=hash_password(password),
            role=UserRole.ADMIN,
            is_active=True,
        )
        db.add(admin)
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise SystemExit(
                "Could not create the administrator. The email or username "
                "may already be in use."
            ) from exc

        print(f"Created administrator account {email}.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
