"""The signed-in customer's own details: name, phone, password and saved addresses."""

from sqlalchemy.orm import Session

from app.core.clock import utcnow
from app.core.errors import NotFoundError, UnprocessableError
from app.core.security import hash_password, verify_password
from app.models import Address, User
from app.repositories.user_repository import AddressRepository, AuthSessionRepository, UserRepository
from app.schemas.account import PasswordChangeIn, ProfileIn, SavedAddressIn
from app.schemas.commerce import AddressOut
from app.services.auth_service import AuthService, IssuedSession

MAX_SAVED_ADDRESSES = 10


def _fields(data: SavedAddressIn) -> dict:
    return {
        "full_name": data.full_name,
        "phone": data.phone,
        "line1": data.line1,
        "line2": data.line2 or None,
        "city": data.city,
        "state": data.state,
        "postal_code": data.postal_code,
    }


class AccountService:
    def __init__(self, session: Session):
        self.session = session
        self.users = UserRepository(session)
        self.addresses = AddressRepository(session)
        self.sessions = AuthSessionRepository(session)

    # ---------- profile and password ----------

    def update_profile(self, user: User, data: ProfileIn) -> User:
        user.full_name = " ".join(data.full_name.split())
        user.phone = data.phone
        return user

    def change_password(self, user: User, data: PasswordChangeIn, user_agent: str | None) -> IssuedSession:
        if not verify_password(user.password_hash, data.current_password):
            raise UnprocessableError("Your current password is incorrect.", code="current_password_wrong")
        if data.new_password == data.current_password:
            raise UnprocessableError("Choose a new password that is different from the current one.", code="password_unchanged")
        user.password_hash = hash_password(data.new_password)
        # Every other browser is signed out. This one gets a fresh sign-in straight away.
        self.sessions.revoke_all_for_user(user.id, "password_changed", utcnow())
        return AuthService(self.session).start_session(user, user_agent)

    # ---------- saved addresses ----------

    def list_addresses(self, user: User) -> list[AddressOut]:
        return [AddressOut.model_validate(a) for a in self.addresses.list_for_user(user.id)]

    def _owned(self, user: User, address_id: int) -> Address:
        address = self.session.get(Address, address_id)
        if address is None or address.user_id != user.id:
            raise NotFoundError("That address isn't in your address book.", code="address_not_found")
        return address

    def add_address(self, user: User, data: SavedAddressIn) -> AddressOut:
        existing = self.addresses.list_for_user(user.id)
        if len(existing) >= MAX_SAVED_ADDRESSES:
            raise UnprocessableError(f"You can save up to {MAX_SAVED_ADDRESSES} addresses. Remove one first.", code="address_limit")
        make_default = data.is_default or not existing
        if make_default:
            self.addresses.clear_default(user.id)
        address = self.addresses.add(Address(user_id=user.id, is_default=make_default, country="IN", **_fields(data)))
        return AddressOut.model_validate(address)

    def update_address(self, user: User, address_id: int, data: SavedAddressIn) -> AddressOut:
        address = self._owned(user, address_id)
        for name, value in _fields(data).items():
            setattr(address, name, value)
        if data.is_default and not address.is_default:
            self.addresses.clear_default(user.id)
            address.is_default = True
        return AddressOut.model_validate(address)

    def set_default(self, user: User, address_id: int) -> AddressOut:
        address = self._owned(user, address_id)
        self.addresses.clear_default(user.id)
        address.is_default = True
        return AddressOut.model_validate(address)

    def delete_address(self, user: User, address_id: int) -> None:
        address = self._owned(user, address_id)
        was_default = address.is_default
        self.session.delete(address)
        self.session.flush()
        remaining = self.addresses.list_for_user(user.id)
        if was_default and remaining:
            remaining[0].is_default = True  # the most recently used one takes over as default
