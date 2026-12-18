from fastapi import APIRouter, Depends, Request, Response, status
from fastapi.responses import JSONResponse

from app.api.cookies import (
    ACCESS_COOKIE,
    CART_COOKIE,
    REFRESH_COOKIE,
    clear_auth_cookies,
    clear_cart_cookie,
    csrf_for,
    issue_csrf,
    read_token,
    set_auth_cookies,
)
from app.api.deps import CsrfProtected, DbSession
from app.core.errors import UnauthorizedError
from app.integrations.rate_limit import rate_limit
from app.schemas.auth import LoginIn, RegisterIn, SessionOut
from app.schemas.common import ErrorResponse
from app.services.auth_service import AuthService, IssuedSession, to_user_out
from app.services.cart_service import CartService

router = APIRouter(prefix="/auth", tags=["Auth"], dependencies=[CsrfProtected])


def _signed_in(request: Request, response: Response, db, issued: IssuedSession) -> SessionOut:
    set_auth_cookies(response, issued.access_token, issued.refresh_token, issued.refresh_expires_at)
    if guest_token := read_token(request, CART_COOKIE):
        CartService(db).merge_guest_cart(guest_token, issued.user.id)
        clear_cart_cookie(response)
    # A new CSRF token at every sign-in, so a token seen before sign-in is worthless after it.
    return SessionOut(user=to_user_out(issued.user), csrf_token=issue_csrf(response))


@router.get("/session", response_model=SessionOut, summary="Who is signed in, plus the CSRF token for writes")
def session(request: Request, response: Response, db: DbSession) -> SessionOut:
    user = None
    if token := request.cookies.get(ACCESS_COOKIE):
        try:
            user = to_user_out(AuthService(db).user_from_access_token(token))
        except UnauthorizedError:
            user = None
    return SessionOut(user=user, csrf_token=csrf_for(request, response), can_refresh=read_token(request, REFRESH_COOKIE) is not None)


@router.post(
    "/register",
    response_model=SessionOut,
    status_code=status.HTTP_201_CREATED,
    responses={409: {"model": ErrorResponse}, 429: {"model": ErrorResponse}},
    dependencies=[Depends(rate_limit("register", limit=5, window_seconds=3600))],
    summary="Create a customer account and sign in",
)
def register(payload: RegisterIn, request: Request, response: Response, db: DbSession) -> SessionOut:
    issued = AuthService(db).register(payload, request.headers.get("user-agent"))
    return _signed_in(request, response, db, issued)


@router.post(
    "/login",
    response_model=SessionOut,
    responses={401: {"model": ErrorResponse}, 429: {"model": ErrorResponse}},
    dependencies=[Depends(rate_limit("login", limit=10, window_seconds=300))],
    summary="Sign in with email and password",
)
def login(payload: LoginIn, request: Request, response: Response, db: DbSession) -> SessionOut:
    issued = AuthService(db).login(payload, request.headers.get("user-agent"))
    return _signed_in(request, response, db, issued)


@router.post(
    "/refresh",
    response_model=SessionOut,
    responses={401: {"model": ErrorResponse}},
    summary="Swap the refresh cookie for new access and refresh cookies",
)
def refresh(request: Request, response: Response, db: DbSession):
    token = read_token(request, REFRESH_COOKIE)
    try:
        if token is None:
            raise UnauthorizedError("Please sign in.", code="not_authenticated")
        issued = AuthService(db).refresh(token, request.headers.get("user-agent"))
    except UnauthorizedError as exc:
        # Returned, not raised: a detected token reuse revokes the sign-in, and that must be committed.
        failed = JSONResponse(status_code=exc.status_code, content={"detail": exc.detail, "code": exc.code})
        if exc.code != "refresh_superseded":  # superseded: the browser already holds the newer cookies
            clear_auth_cookies(failed)
        return failed
    set_auth_cookies(response, issued.access_token, issued.refresh_token, issued.refresh_expires_at)
    return SessionOut(user=to_user_out(issued.user), csrf_token=csrf_for(request, response))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, summary="Sign out this browser")
def logout(request: Request, db: DbSession) -> Response:
    AuthService(db).logout(read_token(request, REFRESH_COOKIE), request.cookies.get(ACCESS_COOKIE))
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    clear_auth_cookies(response)
    return response
