from typing import Annotated

from pydantic import EmailStr, Field, StringConstraints, field_validator

from app.schemas.common import ApiInput, ApiModel

PASSWORD_MIN = 8
PASSWORD_MAX = 128  # Argon2 accepts more, but an upper bound stops huge inputs being hashed

# Kept exactly as typed: leading or trailing spaces in a password are the user's choice.
Password = Annotated[str, StringConstraints(strip_whitespace=False, max_length=PASSWORD_MAX)]


class RegisterIn(ApiInput):
    email: EmailStr = Field(max_length=254)
    password: Password = Field(min_length=PASSWORD_MIN, json_schema_extra={"format": "password"})
    full_name: str = Field(min_length=1, max_length=120)

    @field_validator("password")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Password cannot be only spaces.")
        return value


class LoginIn(ApiInput):
    email: EmailStr = Field(max_length=254)
    password: Password = Field(min_length=1)


class UserOut(ApiModel):
    id: int
    email: str
    full_name: str
    phone: str | None
    role: str


class SessionOut(ApiModel):
    """The browser's view of its session. The CSRF token must be echoed in X-CSRF-Token on every write."""

    user: UserOut | None
    csrf_token: str
    # A refresh cookie is present: when `user` is null, POST /auth/refresh may restore the session.
    can_refresh: bool = False
