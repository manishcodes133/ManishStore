"""Centralised error handling. Every error response has the shape {"detail": str, "code": str}."""

import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import OperationalError
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)


class AppError(Exception):
    """Base class for expected, client-facing errors raised by services."""

    status_code = status.HTTP_400_BAD_REQUEST
    code = "bad_request"

    def __init__(self, detail: str, *, code: str | None = None, status_code: int | None = None):
        super().__init__(detail)
        self.detail = detail
        if code:
            self.code = code
        if status_code:
            self.status_code = status_code


class NotFoundError(AppError):
    status_code = status.HTTP_404_NOT_FOUND
    code = "not_found"


class ConflictError(AppError):
    status_code = status.HTTP_409_CONFLICT
    code = "conflict"


class UnauthorizedError(AppError):
    status_code = status.HTTP_401_UNAUTHORIZED
    code = "not_authenticated"


class ForbiddenError(AppError):
    status_code = status.HTTP_403_FORBIDDEN
    code = "forbidden"


class UnprocessableError(AppError):
    """Well-formed input that breaks a business rule (e.g. an expired coupon)."""

    status_code = status.HTTP_422_UNPROCESSABLE_CONTENT
    code = "unprocessable"


def _json(status_code: int, detail: str, code: str, **extra: object) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={"detail": detail, "code": code, **extra})


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def handle_app_error(_: Request, exc: AppError) -> JSONResponse:
        return _json(exc.status_code, exc.detail, exc.code)

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        errors = [{"loc": [str(p) for p in err.get("loc", ())], "message": err.get("msg", "Invalid value")} for err in exc.errors()]
        return _json(status.HTTP_422_UNPROCESSABLE_CONTENT, "Request validation failed.", "validation_error", errors=errors)

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_error(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        detail = exc.detail if isinstance(exc.detail, str) else "Request failed."
        code = {404: "not_found", 405: "method_not_allowed"}.get(exc.status_code, "http_error")
        return _json(exc.status_code, detail, code)

    @app.exception_handler(OperationalError)
    async def handle_lock_contention(_: Request, exc: OperationalError) -> JSONResponse:
        # 1213 deadlock, 1205 lock wait timeout: the transaction was rolled back and is safe to retry
        # (checkout retries reuse their Idempotency-Key, so they can never create a second order).
        if getattr(exc.orig, "args", (None,))[0] in (1205, 1213):
            logger.warning("Lock contention: %s", exc.orig)
            return _json(status.HTTP_409_CONFLICT, "The store is busy. Please try again.", "busy_retry")
        logger.exception("Database error", exc_info=exc)
        return _json(status.HTTP_500_INTERNAL_SERVER_ERROR, "An unexpected error occurred.", "internal_error")

    @app.exception_handler(Exception)
    async def handle_unexpected(_: Request, exc: Exception) -> JSONResponse:
        # Full details go to the log only; clients never see internals.
        logger.exception("Unhandled error", exc_info=exc)
        return _json(status.HTTP_500_INTERNAL_SERVER_ERROR, "An unexpected error occurred.", "internal_error")
