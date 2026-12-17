"""Shared FastAPI dependencies: database session, CSRF check, current user and roles."""

from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.api.cookies import ACCESS_COOKIE, CART_COOKIE, CSRF_COOKIE, CSRF_HEADER, read_token
from app.core.errors import ForbiddenError, UnauthorizedError
from app.core.security import tokens_match
from app.db.session import get_db
from app.models import User
from app.models.enums import RoleName
from app.services.auth_service import AuthService
from app.services.cart_service import CartOwner

DbSession = Annotated[Session, Depends(get_db)]

UNSAFE_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})


def csrf_protect(request: Request) -> None:
    """Double-submit check for cookie-authenticated writes: the X-CSRF-Token header must equal the ms_csrf cookie.

    A cross-site page can make the browser send cookies, but it can't read our cookie to copy it into a header.
    """
    if request.method not in UNSAFE_METHODS:
        return
    cookie = read_token(request, CSRF_COOKIE)
    header = request.headers.get(CSRF_HEADER, "")
    if not cookie or not header or not tokens_match(cookie, header):
        raise ForbiddenError("Your session token is missing or out of date. Reload the page and try again.", code="csrf_failed")


CsrfProtected = Depends(csrf_protect)


def optional_user(request: Request, db: DbSession) -> User | None:
    """The signed-in user; None for guests. An expired or revoked sign-in is a 401, never a silent guest."""
    token = request.cookies.get(ACCESS_COOKIE)
    if not token:
        return None
    return AuthService(db).user_from_access_token(token)


def current_user(user: Annotated[User | None, Depends(optional_user)]) -> User:
    if user is None:
        raise UnauthorizedError("Please sign in to continue.", code="not_authenticated")
    return user


def admin_user(user: Annotated[User, Depends(current_user)]) -> User:
    if user.role.name != RoleName.ADMIN.value:
        raise ForbiddenError("You don't have permission to do that.", code="forbidden")
    return user


OptionalUser = Annotated[User | None, Depends(optional_user)]
CurrentUser = Annotated[User, Depends(current_user)]
AdminUser = Annotated[User, Depends(admin_user)]


def cart_owner(request: Request, user: OptionalUser) -> CartOwner:
    if user is not None:
        return CartOwner(user_id=user.id)
    return CartOwner(guest_token=read_token(request, CART_COOKIE))


Owner = Annotated[CartOwner, Depends(cart_owner)]
