"""Cookie names and attributes. Auth and cart cookies are httpOnly, so page scripts can never read them.

SameSite=Lax keeps them off cross-site POSTs; the double-submit CSRF token (readable cookie +
X-CSRF-Token header) is a second, independent check on every write.
"""

import re
from datetime import datetime

from fastapi import Request, Response

from app.core.clock import utcnow
from app.core.config import get_settings
from app.core.security import new_token

ACCESS_COOKIE = "ms_access"
REFRESH_COOKIE = "ms_refresh"
CSRF_COOKIE = "ms_csrf"
CART_COOKIE = "ms_cart"
CSRF_HEADER = "X-CSRF-Token"

GUEST_CART_DAYS = 30
_TOKEN = re.compile(r"^[A-Za-z0-9_-]{43}$")  # the shape new_token() produces


def _settings():
    return get_settings()


def _api_path() -> str:
    return _settings().api_prefix


def _set(response: Response, name: str, value: str, *, max_age: int, path: str, http_only: bool = True) -> None:
    s = _settings()
    response.set_cookie(
        name,
        value,
        max_age=max_age,
        path=path,
        domain=s.cookie_domain,
        secure=s.secure_cookies,
        httponly=http_only,
        samesite="lax",
    )


def _delete(response: Response, name: str, path: str, http_only: bool = True) -> None:
    s = _settings()
    response.delete_cookie(name, path=path, domain=s.cookie_domain, secure=s.secure_cookies, httponly=http_only, samesite="lax")


def read_token(request: Request, name: str) -> str | None:
    """A cookie value, if it has the shape of a token this API issued."""
    value = request.cookies.get(name)
    return value if value and _TOKEN.match(value) else None


# ---------- auth ----------


def set_auth_cookies(response: Response, access_token: str, refresh_token: str, refresh_expires_at: datetime) -> None:
    s = _settings()
    _set(response, ACCESS_COOKIE, access_token, max_age=s.access_token_minutes * 60, path=_api_path())
    # The refresh token is only ever sent to the auth endpoints.
    refresh_age = max(0, int((refresh_expires_at - utcnow()).total_seconds()))
    _set(response, REFRESH_COOKIE, refresh_token, max_age=refresh_age, path=f"{_api_path()}/auth")


def clear_auth_cookies(response: Response) -> None:
    _delete(response, ACCESS_COOKIE, _api_path())
    _delete(response, REFRESH_COOKIE, f"{_api_path()}/auth")


# ---------- CSRF ----------


def issue_csrf(response: Response) -> str:
    token = new_token()
    # Readable by page scripts on purpose (double submit); it grants nothing on its own.
    _set(response, CSRF_COOKIE, token, max_age=_settings().refresh_token_days * 86400, path="/", http_only=False)
    return token


def csrf_for(request: Request, response: Response) -> str:
    """The current CSRF token, issuing one if the browser has none."""
    return read_token(request, CSRF_COOKIE) or issue_csrf(response)


# ---------- guest cart ----------


def set_cart_cookie(response: Response, token: str) -> None:
    _set(response, CART_COOKIE, token, max_age=GUEST_CART_DAYS * 86400, path=_api_path())


def clear_cart_cookie(response: Response) -> None:
    _delete(response, CART_COOKIE, _api_path())
