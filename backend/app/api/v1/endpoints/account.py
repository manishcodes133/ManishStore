from typing import Annotated

from fastapi import APIRouter, Depends, Path, Request, Response, status

from app.api.cookies import issue_csrf, set_auth_cookies
from app.api.deps import CsrfProtected, CurrentUser, DbSession
from app.integrations.rate_limit import rate_limit
from app.schemas.account import PasswordChangeIn, ProfileIn, SavedAddressIn
from app.schemas.auth import SessionOut, UserOut
from app.schemas.commerce import AddressOut
from app.schemas.common import ErrorResponse
from app.services.account_service import AccountService
from app.services.auth_service import to_user_out

router = APIRouter(prefix="/account", tags=["Account"], dependencies=[CsrfProtected])

AddressId = Annotated[int, Path(ge=1)]
NOT_FOUND = {404: {"model": ErrorResponse}}


@router.patch("/profile", response_model=UserOut, responses={422: {"model": ErrorResponse}}, summary="Change your name or phone number")
def update_profile(payload: ProfileIn, user: CurrentUser, db: DbSession) -> UserOut:
    return to_user_out(AccountService(db).update_profile(user, payload))


@router.post(
    "/password",
    response_model=SessionOut,
    responses={422: {"model": ErrorResponse}, 429: {"model": ErrorResponse}},
    dependencies=[Depends(rate_limit("password", limit=5, window_seconds=600))],
    summary="Change your password. Other browsers are signed out; this one stays signed in.",
)
def change_password(payload: PasswordChangeIn, request: Request, response: Response, user: CurrentUser, db: DbSession) -> SessionOut:
    issued = AccountService(db).change_password(user, payload, request.headers.get("user-agent"))
    set_auth_cookies(response, issued.access_token, issued.refresh_token, issued.refresh_expires_at)
    return SessionOut(user=to_user_out(issued.user), csrf_token=issue_csrf(response))


@router.get("/addresses", response_model=list[AddressOut], summary="Saved addresses, default first")
def list_addresses(user: CurrentUser, db: DbSession) -> list[AddressOut]:
    return AccountService(db).list_addresses(user)


@router.post(
    "/addresses",
    response_model=AddressOut,
    status_code=status.HTTP_201_CREATED,
    responses={422: {"model": ErrorResponse}},
    summary="Save an address. The first one saved becomes the default.",
)
def add_address(payload: SavedAddressIn, user: CurrentUser, db: DbSession) -> AddressOut:
    return AccountService(db).add_address(user, payload)


@router.patch("/addresses/{address_id}", response_model=AddressOut, responses=NOT_FOUND, summary="Edit a saved address")
def update_address(address_id: AddressId, payload: SavedAddressIn, user: CurrentUser, db: DbSession) -> AddressOut:
    return AccountService(db).update_address(user, address_id, payload)


@router.post("/addresses/{address_id}/default", response_model=AddressOut, responses=NOT_FOUND, summary="Make this the default address")
def set_default_address(address_id: AddressId, user: CurrentUser, db: DbSession) -> AddressOut:
    return AccountService(db).set_default(user, address_id)


@router.delete("/addresses/{address_id}", status_code=status.HTTP_204_NO_CONTENT, responses=NOT_FOUND, summary="Remove a saved address")
def delete_address(address_id: AddressId, user: CurrentUser, db: DbSession) -> Response:
    AccountService(db).delete_address(user, address_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
