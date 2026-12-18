from pydantic import Field, field_validator

from app.schemas.auth import PASSWORD_MIN, Password
from app.schemas.commerce import AddressIn, Phone
from app.schemas.common import ApiInput


class ProfileIn(ApiInput):
    full_name: str = Field(min_length=1, max_length=120)
    phone: Phone | None = None


class PasswordChangeIn(ApiInput):
    current_password: Password = Field(min_length=1)
    new_password: Password = Field(min_length=PASSWORD_MIN, json_schema_extra={"format": "password"})

    @field_validator("new_password")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Password cannot be only spaces.")
        return value


class SavedAddressIn(AddressIn):
    is_default: bool = False
