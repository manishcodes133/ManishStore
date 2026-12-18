"""Fixed-window rate limits per client address, counted in Redis.

If Redis is unavailable the request is allowed through: a cache outage must not lock customers out of sign-in.
"""

import logging
import time
from collections.abc import Callable

from fastapi import Request

from app.core.errors import AppError
from app.integrations import redis_client

logger = logging.getLogger(__name__)


class RateLimitedError(AppError):
    status_code = 429
    code = "rate_limited"


def rate_limit(scope: str, limit: int, window_seconds: int) -> Callable[[Request], None]:
    """A FastAPI dependency allowing `limit` requests per `window_seconds` for each client address."""

    def check(request: Request) -> None:
        now = int(time.time())
        address = request.client.host if request.client else "unknown"
        key = f"ratelimit:{scope}:{address}:{now // window_seconds}"
        try:
            redis = redis_client.get_redis()
            count = redis.incr(key)
            if count == 1:
                redis.expire(key, window_seconds)
        except Exception:
            logger.warning("Rate limiting unavailable for %s; allowing the request", scope, exc_info=True)
            return
        if count > limit:
            wait = window_seconds - now % window_seconds
            raise RateLimitedError(f"Too many attempts. Please wait {wait} seconds and try again.")

    return check
