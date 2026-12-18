"""Read-through cache for public catalogue responses, kept in Redis.

Keys carry a catalogue version. Any write that changes what the storefront shows (product edits, stock
moving through checkout, new reviews) calls `invalidate_catalog()`, which bumps the version, so every older
entry is unreachable at once. Entries also expire after CATALOG_TTL_SECONDS as a safety net.

The cache fails open: if Redis is down, every request is served from the database.
"""

import hashlib
import logging
from collections.abc import Callable

from pydantic import BaseModel

from app.integrations import redis_client

logger = logging.getLogger(__name__)

CATALOG_TTL_SECONDS = 300
VERSION_KEY = "cache:catalog:version"


def _version(redis) -> str:
    return redis.get(VERSION_KEY) or "0"


def read_through[T: BaseModel](model: type[T], namespace: str, params: str, load: Callable[[], T]) -> T:
    """Returns the cached `model` for these params, or runs `load` and caches its result."""
    try:
        redis = redis_client.get_redis()
        key = f"cache:{namespace}:{_version(redis)}:{hashlib.sha256(params.encode()).hexdigest()}"
        cached = redis.get(key)
    except Exception:
        logger.warning("Cache unavailable; reading %s from the database", namespace, exc_info=True)
        return load()
    if cached is not None:
        return model.model_validate_json(cached)
    value = load()
    try:
        redis.set(key, value.model_dump_json(by_alias=True), ex=CATALOG_TTL_SECONDS)
    except Exception:
        logger.warning("Could not cache %s", namespace, exc_info=True)
    return value


def invalidate_catalog() -> None:
    try:
        redis_client.get_redis().incr(VERSION_KEY)
    except Exception:
        # Entries also expire on their own, so a missed bump only delays fresh data by CATALOG_TTL_SECONDS.
        logger.warning("Could not invalidate the catalogue cache", exc_info=True)
