"""Create an admin account, or give an existing account the admin role.

    python -m app.scripts.create_admin --email you@example.com --name "Your Name"

The password is asked for interactively (never pass it on the command line, where shell history keeps it).
"""

import argparse
import getpass
import sys

from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import User
from app.models.enums import RoleName
from app.repositories.user_repository import UserRepository
from app.schemas.auth import PASSWORD_MAX, PASSWORD_MIN
from app.services.auth_service import normalise_email


def promote_or_create(session: Session, email: str, name: str | None) -> str:
    users = UserRepository(session)
    admin_role = users.role(RoleName.ADMIN.value)
    user = users.get_by_email(email)
    if user is not None:
        user.role = admin_role
        session.commit()
        return f"{email} now has the admin role."

    password = getpass.getpass("Password for the new admin account: ")
    if not PASSWORD_MIN <= len(password) <= PASSWORD_MAX or not password.strip():
        sys.exit(f"The password must be {PASSWORD_MIN}–{PASSWORD_MAX} characters.")
    if getpass.getpass("Repeat the password: ") != password:
        sys.exit("The passwords don't match.")
    users.add(User(email=email, password_hash=hash_password(password), full_name=name or email.split("@")[0], role=admin_role))
    session.commit()
    return f"Admin account created for {email}."


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", help="Full name (new accounts only)")
    args = parser.parse_args()
    with SessionLocal() as session:
        print(promote_or_create(session, normalise_email(args.email), args.name))


if __name__ == "__main__":
    main()
