"""Engine and session factory. One session per request, committed or rolled back by the caller."""

from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings


def build_engine(url: str, *, tls: bool = False, ca_file: str = "") -> Engine:
    # TLS for hosted MySQL (TiDB Cloud). Certificate and host name are verified, never skipped.
    connect_args: dict[str, object] = {}
    if tls:
        connect_args["ssl_verify_identity"] = True
        if ca_file:
            connect_args["ssl_ca"] = ca_file
    return create_engine(
        url,
        connect_args=connect_args,
        # InnoDB's default (REPEATABLE READ) takes gap locks and pins each transaction to an early snapshot;
        # checkout needs to see what concurrent checkouts committed, and gap locks make them deadlock.
        isolation_level="READ COMMITTED",
        pool_pre_ping=True,  # drop connections MySQL closed while idle
        pool_recycle=1800,
        pool_size=10,
        max_overflow=10,
    )


settings = get_settings()
engine = build_engine(settings.database_url(), tls=settings.mysql_ssl, ca_file=settings.mysql_ssl_ca)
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
