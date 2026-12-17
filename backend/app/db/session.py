"""Engine and session factory. One session per request, committed or rolled back by the caller."""

from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings


def build_engine(url: str) -> Engine:
    return create_engine(
        url,
        # InnoDB's default (REPEATABLE READ) takes gap locks and pins each transaction to an early snapshot;
        # checkout needs to see what concurrent checkouts committed, and gap locks make them deadlock.
        isolation_level="READ COMMITTED",
        pool_pre_ping=True,  # drop connections MySQL closed while idle
        pool_recycle=1800,
        pool_size=10,
        max_overflow=10,
    )


engine = build_engine(get_settings().database_url())
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    """FastAPI dependency. Rolls back on error so a failed request never leaves a half-written transaction."""
    session = SessionLocal()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
