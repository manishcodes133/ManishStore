from datetime import UTC, datetime


def utcnow() -> datetime:
    """Naive UTC, matching how timestamps are stored (MySQL runs at +00:00)."""
    return datetime.now(UTC).replace(tzinfo=None)
