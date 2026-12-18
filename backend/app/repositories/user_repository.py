from datetime import datetime

from sqlalchemy import exists, select, update
from sqlalchemy.orm import Session

from app.models import Address, AuthSession, Role, User


class UserRepository:
    def __init__(self, session: Session):
        self.session = session

    def get(self, user_id: int) -> User | None:
        return self.session.get(User, user_id)

    def get_by_email(self, email: str) -> User | None:
        return self.session.scalar(select(User).where(User.email == email))

    def role(self, name: str) -> Role:
        role = self.session.scalar(select(Role).where(Role.name == name))
        if role is None:  # roles are seeded by the first migration's seed step
            raise RuntimeError(f"Role {name!r} is missing; run `python -m app.db.seed`.")
        return role

    def add(self, user: User) -> User:
        self.session.add(user)
        self.session.flush()
        return user


class AuthSessionRepository:
    def __init__(self, session: Session):
        self.session = session

    def add(self, row: AuthSession) -> AuthSession:
        self.session.add(row)
        self.session.flush()
        return row

    def get_by_hash_for_update(self, token_hash: str) -> AuthSession | None:
        # Row lock: two refreshes with the same token are serialised, so only one can rotate it.
        return self.session.scalar(select(AuthSession).where(AuthSession.token_hash == token_hash).with_for_update())

    def revoke_family(self, family_id: str, reason: str, now: datetime) -> None:
        self.session.execute(
            update(AuthSession)
            .where(AuthSession.family_id == family_id, AuthSession.revoked_at.is_(None))
            .values(revoked_at=now, revoked_reason=reason)
        )

    def revoke_all_for_user(self, user_id: int, reason: str, now: datetime) -> None:
        self.session.execute(
            update(AuthSession)
            .where(AuthSession.user_id == user_id, AuthSession.revoked_at.is_(None))
            .values(revoked_at=now, revoked_reason=reason)
        )

    def family_is_active(self, family_id: str, user_id: int, now: datetime) -> bool:
        return bool(
            self.session.scalar(
                select(
                    exists().where(
                        AuthSession.family_id == family_id,
                        AuthSession.user_id == user_id,
                        AuthSession.revoked_at.is_(None),
                        AuthSession.expires_at > now,
                    )
                )
            )
        )


class AddressRepository:
    def __init__(self, session: Session):
        self.session = session

    def list_for_user(self, user_id: int) -> list[Address]:
        stmt = select(Address).where(Address.user_id == user_id).order_by(Address.is_default.desc(), Address.updated_at.desc())
        return list(self.session.scalars(stmt))

    def add(self, address: Address) -> Address:
        self.session.add(address)
        self.session.flush()
        return address

    def clear_default(self, user_id: int) -> None:
        self.session.execute(update(Address).where(Address.user_id == user_id, Address.is_default.is_(True)).values(is_default=False))
