"""Test fixtures.

Tests run against a real MySQL database (MYSQL_TEST_DATABASE), built with the actual Alembic
migrations, so SQL behaviour matches production. Every test runs inside a transaction that is
rolled back afterwards, so tests are isolated and can run in any order.
"""

from collections.abc import Iterator
from decimal import Decimal
from itertools import count
from pathlib import Path

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine, select, text
from sqlalchemy.orm import Session

from alembic import command
from app.core.config import get_settings
from app.db import seed
from app.db.session import get_db
from app.integrations import redis_client
from app.integrations.cache import invalidate_catalog
from app.main import app
from app.models import Order, OrderItem, Product, Review, Role, User
from app.models.enums import OrderStatus, ReviewStatus, RoleName

BACKEND_DIR = Path(__file__).resolve().parents[2]
# A frozen six-product catalogue, so tests do not change whenever the demo catalogue grows.
TEST_CATALOG = Path(__file__).parent / "fixtures" / "catalog.json"


@pytest.fixture(scope="session")
def engine() -> Iterator[Engine]:
    settings = get_settings()
    url = settings.database_url(settings.mysql_test_database)
    test_engine = create_engine(url, pool_pre_ping=True, isolation_level="READ COMMITTED")  # same as the app

    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    cfg.cmd_opts = type("Opts", (), {"x": [f"db_url={url}"]})()
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")

    with Session(test_engine) as session:
        seed.run(session, TEST_CATALOG)

    yield test_engine
    test_engine.dispose()


@pytest.fixture
def db(engine: Engine) -> Iterator[Session]:
    connection = engine.connect()
    outer = connection.begin()
    # Commits inside the code under test become SAVEPOINT releases; the outer rollback undoes everything.
    session = Session(bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False)
    try:
        yield session
    finally:
        session.close()
        outer.rollback()
        connection.close()


@pytest.fixture
def client(db: Session) -> Iterator[TestClient]:
    def override() -> Iterator[Session]:
        yield db

    app.dependency_overrides[get_db] = override
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


# ---------- builders ----------

_seq = count(1)


@pytest.fixture
def make_user(db: Session):
    def _make(full_name: str = "Asha Verma") -> User:
        role = db.scalar(select(Role).where(Role.name == RoleName.CUSTOMER.value))
        user = User(email=f"user{next(_seq)}@example.com", password_hash="x", full_name=full_name, role=role)
        db.add(user)
        db.flush()
        return user

    return _make


@pytest.fixture
def make_order(db: Session):
    def _make(lines: list[tuple[str, int]], status: OrderStatus = OrderStatus.PAID) -> Order:
        n = next(_seq)
        order = Order(
            order_number=f"TEST-{n:06d}",
            status=status,
            subtotal=Decimal("0"),
            grand_total=Decimal("0"),
            contact_email="buyer@example.com",
            contact_phone="9999999999",
            shipping_address={},
            billing_address={},
        )
        for slug, qty in lines:
            product = db.scalar(select(Product).where(Product.slug == slug))
            order.items.append(
                OrderItem(
                    product_id=product.id,
                    product_name=product.name,
                    sku=product.sku,
                    unit_price=product.price,
                    quantity=qty,
                    line_total=product.price * qty,
                )
            )
        db.add(order)
        db.flush()
        invalidate_catalog()  # sales and stock changed: cached storefront responses are stale
        return order

    return _make


@pytest.fixture
def make_review(db: Session, make_user):
    def _make(
        slug: str, rating: int, status: ReviewStatus = ReviewStatus.APPROVED, body: str = "Great product.", full_name: str = "Asha Verma"
    ) -> Review:
        product = db.scalar(select(Product).where(Product.slug == slug))
        review = Review(
            product_id=product.id, user=make_user(full_name), rating=rating, body=body, status=status, is_verified_purchase=True
        )
        db.add(review)
        db.flush()
        invalidate_catalog()  # ratings changed
        return review

    return _make


@pytest.fixture
def product(db: Session):
    def _get(slug: str) -> Product:
        return db.scalar(select(Product).where(Product.slug == slug))

    return _get


@pytest.fixture(autouse=True)
def _mysql_strict_mode(db: Session) -> None:
    db.execute(text("SET SESSION sql_mode = 'STRICT_ALL_TABLES,ONLY_FULL_GROUP_BY,NO_ZERO_DATE'"))


# ---------- redis ----------


class FakeRedis:
    """The few Redis commands the cache and rate limiter use. Each test gets an empty one."""

    def __init__(self) -> None:
        self.values: dict[str, str] = {}

    def get(self, key: str) -> str | None:
        return self.values.get(key)

    def set(self, key: str, value: str, ex: int | None = None) -> bool:
        self.values[key] = value
        return True

    def incr(self, key: str) -> int:
        self.values[key] = str(int(self.values.get(key, "0")) + 1)
        return int(self.values[key])

    def expire(self, key: str, seconds: int) -> bool:
        return key in self.values

    def ping(self) -> bool:
        return True


@pytest.fixture(autouse=True)
def fake_redis(monkeypatch: pytest.MonkeyPatch) -> FakeRedis:
    fake = FakeRedis()
    monkeypatch.setattr(redis_client, "get_redis", lambda: fake)
    return fake


# ---------- auth helpers ----------

API = "/api/v1"
PASSWORD = "correct horse battery"


def use_session(client: TestClient, body: dict) -> dict:
    """Keeps the client's X-CSRF-Token header in step with the token the API just issued."""
    if "csrfToken" in body:
        client.headers["X-CSRF-Token"] = body["csrfToken"]
    return body


@pytest.fixture
def csrf(client: TestClient) -> str:
    """Starts a browser session: gets the CSRF cookie and sends it back as a header on every write."""
    return use_session(client, client.get(f"{API}/auth/session").json())["csrfToken"]


@pytest.fixture
def register(client: TestClient, csrf):
    def _register(email: str | None = None, password: str = PASSWORD, full_name: str = "Asha Verma") -> dict:
        response = client.post(
            f"{API}/auth/register", json={"email": email or f"shopper{next(_seq)}@example.com", "password": password, "fullName": full_name}
        )
        assert response.status_code == 201, response.text
        return use_session(client, response.json())

    return _register


@pytest.fixture
def login(client: TestClient, csrf):
    def _login(email: str, password: str = PASSWORD):
        response = client.post(f"{API}/auth/login", json={"email": email, "password": password})
        if response.status_code == 200:
            use_session(client, response.json())
        return response

    return _login


@pytest.fixture
def make_account(db: Session):
    """A user with a real password, created directly in the database."""
    from app.core.security import hash_password

    def _make(role: RoleName = RoleName.CUSTOMER, email: str | None = None, password: str = PASSWORD) -> User:
        user = User(
            email=email or f"account{next(_seq)}@example.com",
            password_hash=hash_password(password),
            full_name="Test Account",
            role=db.scalar(select(Role).where(Role.name == role.value)),
        )
        db.add(user)
        db.flush()
        return user

    return _make


COOKIE_PATHS = {"ms_access": API, "ms_refresh": f"{API}/auth", "ms_cart": API, "ms_csrf": "/"}


def replace_cookie(client: TestClient, name: str, value: str) -> None:
    """Puts back or overwrites a cookie the way the API sets it (simulates a replayed or copied cookie)."""
    domain = next(c.domain for c in client.cookies.jar)  # the test host, as the cookie jar records it
    path = COOKIE_PATHS[name]
    if any(c.name == name for c in client.cookies.jar):
        client.cookies.delete(name, domain=domain, path=path)
    client.cookies.set(name, value, domain=domain, path=path)
