"""Accounts and sign-in sessions.

A sign-in is a short-lived access token (JWT) plus an opaque refresh token. Each refresh replaces
the refresh token with a new one (rotation). Presenting a refresh token that was already replaced
means it was copied, so the whole sign-in is revoked.
"""

import secrets
from contextlib import suppress
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.clock import utcnow
from app.core.config import get_settings
from app.core.errors import ConflictError, UnauthorizedError
from app.core.security import (
    InvalidTokenError,
    create_access_token,
    decode_access_token,
    hash_password,
    new_token,
    password_needs_rehash,
    token_digest,
    verify_password,
)
from app.models import AuthSession, User
from app.models.enums import RoleName
from app.repositories.user_repository import AuthSessionRepository, UserRepository
from app.schemas.auth import LoginIn, RegisterIn, UserOut

# Two tabs can refresh with the same token at once. The loser gets this long to notice that the
# winner already stored new cookies, instead of being treated as a stolen token.
REFRESH_RACE_GRACE = timedelta(seconds=30)


@dataclass(frozen=True)
class IssuedSession:
    user: User
    access_token: str
    refresh_token: str
    refresh_expires_at: datetime


def to_user_out(user: User) -> UserOut:
    return UserOut(id=user.id, email=user.email, full_name=user.full_name, phone=user.phone, role=user.role.name)


def normalise_email(email: str) -> str:
    return email.strip().lower()


class AuthService:
    def __init__(self, session: Session):
        self.session = session
        self.users = UserRepository(session)
        self.sessions = AuthSessionRepository(session)
        self.settings = get_settings()

    # ---------- accounts ----------

    def register(self, data: RegisterIn, user_agent: str | None) -> IssuedSession:
        email = normalise_email(data.email)
        if self.users.get_by_email(email):
            raise ConflictError("An account with this email already exists. Try signing in.", code="email_taken")
        user = User(
            email=email,
            password_hash=hash_password(data.password),
            full_name=" ".join(data.full_name.split()),
            role=self.users.role(RoleName.CUSTOMER.value),
            last_login_at=utcnow(),
        )
        try:
            with self.session.begin_nested():
                self.users.add(user)
        except IntegrityError as exc:  # the same email registered concurrently
            raise ConflictError("An account with this email already exists. Try signing in.", code="email_taken") from exc
        return self._start(user, user_agent)

    def login(self, data: LoginIn, user_agent: str | None) -> IssuedSession:
        user = self.users.get_by_email(normalise_email(data.email))
        # Always verify (against a dummy hash for unknown emails) so timing doesn't reveal which emails exist.
        valid = verify_password(user.password_hash if user else None, data.password)
        if not user or not valid or not user.is_active:
            raise UnauthorizedError("Incorrect email or password.", code="invalid_credentials")
        if password_needs_rehash(user.password_hash):
            user.password_hash = hash_password(data.password)
        user.last_login_at = utcnow()
        return self._start(user, user_agent)

    # ---------- sessions ----------

    def _start(self, user: User, user_agent: str | None, family_id: str | None = None) -> IssuedSession:
        refresh_token = new_token()
        expires_at = utcnow() + timedelta(days=self.settings.refresh_token_days)
        family = family_id or secrets.token_hex(16)
        self.sessions.add(
            AuthSession(
                user_id=user.id,
                family_id=family,
                token_hash=token_digest(refresh_token),
                expires_at=expires_at,
                user_agent=(user_agent or "")[:255] or None,
            )
        )
        return IssuedSession(
            user=user,
            access_token=create_access_token(user.id, family, user.role.name),
            refresh_token=refresh_token,
            refresh_expires_at=expires_at,
        )

    def start_session(self, user: User, user_agent: str | None) -> IssuedSession:
        """A new sign-in for this user, e.g. right after a password change."""
        return self._start(user, user_agent)

    def refresh(self, refresh_token: str, user_agent: str | None) -> IssuedSession:
        now = utcnow()
        row = self.sessions.get_by_hash_for_update(token_digest(refresh_token))
        if row is None:
            raise UnauthorizedError("Your session has ended. Please sign in again.", code="session_expired")

        if row.revoked_at is not None:
            if row.revoked_reason == "rotated" and now - row.revoked_at <= REFRESH_RACE_GRACE:
                # Another request rotated this token moments ago and the browser already holds the new one.
                raise UnauthorizedError("The session was just refreshed. Retry the request.", code="refresh_superseded")
            if row.revoked_reason == "rotated":
                # An old token came back long after it was replaced: assume it was stolen.
                self.sessions.revoke_family(row.family_id, "reuse_detected", now)
            raise UnauthorizedError("Your session has ended. Please sign in again.", code="session_expired")

        user = self.users.get(row.user_id)
        if row.expires_at <= now or user is None or not user.is_active:
            self.sessions.revoke_family(row.family_id, "expired", now)
            raise UnauthorizedError("Your session has ended. Please sign in again.", code="session_expired")

        row.revoked_at = now
        row.revoked_reason = "rotated"
        return self._start(user, user_agent, family_id=row.family_id)

    def logout(self, refresh_token: str | None, access_token: str | None) -> None:
        now = utcnow()
        if refresh_token:
            row = self.sessions.get_by_hash_for_update(token_digest(refresh_token))
            if row is not None:
                self.sessions.revoke_family(row.family_id, "logout", now)
                return
        if access_token:  # refresh cookie already gone: end the sign-in the access token belongs to
            with suppress(InvalidTokenError):
                self.sessions.revoke_family(decode_access_token(access_token).session_family, "logout", now)

    def user_from_access_token(self, access_token: str) -> User:
        """The signed-in user, or UnauthorizedError. `session_expired` tells the browser to refresh."""
        try:
            claims = decode_access_token(access_token)
        except InvalidTokenError as exc:
            if exc.expired:
                raise UnauthorizedError("Your session has expired.", code="access_expired") from exc
            raise UnauthorizedError("Please sign in.", code="not_authenticated") from exc
        user = self.users.get(claims.user_id)
        if user is None or not user.is_active or not self.sessions.family_is_active(claims.session_family, user.id, utcnow()):
            raise UnauthorizedError("Your session has ended. Please sign in again.", code="session_expired")
        return user
