"""Read queries behind the admin dashboard and its tables. Writes go through the services."""

from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from sqlalchemy import ColumnElement, Select, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models import Brand, Category, Inventory, Order, OrderItem, Product, Role, User
from app.models.enums import SOLD_ORDER_STATUSES, OrderStatus, RoleName
from app.models.types import ZERO

# Calendar days are counted in Indian Standard Time, the store's time zone (the database stores UTC).
STORE_UTC_OFFSET = "+05:30"
LOW_STOCK_LIMIT = 10

ProductStatusFilter = Literal["all", "active", "archived"]
StockFilter = Literal["all", "low", "out"]
ProductSortKey = Literal["updated", "name", "price_asc", "price_desc", "stock"]

AVAILABLE = Inventory.quantity - Inventory.reserved
SOLD = Order.status.in_(SOLD_ORDER_STATUSES)


def _store_date(column):
    return func.date(func.convert_tz(column, "+00:00", STORE_UTC_OFFSET))


def _contains(term: str, *columns) -> ColumnElement[bool]:
    return or_(*(c.contains(term, autoescape=True) for c in columns))


class AdminRepository:
    def __init__(self, session: Session):
        self.session = session

    # ---------- dashboard ----------

    def sales_totals(self, start: datetime, end: datetime) -> tuple[Decimal, int]:
        revenue, orders = self.session.execute(
            select(func.coalesce(func.sum(Order.grand_total), ZERO), func.count(Order.id)).where(
                SOLD, Order.created_at >= start, Order.created_at < end
            )
        ).one()
        return Decimal(revenue), int(orders)

    def daily_sales(self, start: datetime, end: datetime) -> dict[date, tuple[Decimal, int]]:
        day = _store_date(Order.created_at).label("day")
        rows = self.session.execute(
            select(day, func.sum(Order.grand_total), func.count(Order.id))
            .where(SOLD, Order.created_at >= start, Order.created_at < end)
            .group_by(day)
        ).all()
        return {(d if isinstance(d, date) else date.fromisoformat(str(d))): (Decimal(r), int(n)) for d, r, n in rows}

    def new_customers(self, start: datetime, end: datetime) -> int:
        return int(
            self.session.scalar(
                select(func.count(User.id))
                .join(User.role)
                .where(Role.name == RoleName.CUSTOMER.value, User.created_at >= start, User.created_at < end)
            )
            or 0
        )

    def status_counts(self, start: datetime, end: datetime) -> list[tuple[str, int]]:
        rows = self.session.execute(
            select(Order.status, func.count(Order.id)).where(Order.created_at >= start, Order.created_at < end).group_by(Order.status)
        ).all()
        return [(status.value, int(n)) for status, n in rows]

    def awaiting_payment(self) -> int:
        return int(self.session.scalar(select(func.count(Order.id)).where(Order.status == OrderStatus.PENDING_PAYMENT)) or 0)

    def top_products(self, start: datetime, end: datetime, limit: int = 5) -> list[tuple[int | None, str, str, int, Decimal]]:
        units = func.sum(OrderItem.quantity).label("units")
        rows = self.session.execute(
            select(OrderItem.product_id, func.max(OrderItem.product_name), OrderItem.sku, units, func.sum(OrderItem.line_total))
            .join(Order, Order.id == OrderItem.order_id)
            .where(SOLD, Order.created_at >= start, Order.created_at < end)
            .group_by(OrderItem.product_id, OrderItem.sku)
            .order_by(units.desc(), OrderItem.sku)
            .limit(limit)
        ).all()
        return [(pid, name, sku, int(u), Decimal(r)) for pid, name, sku, u, r in rows]

    def low_stock(self, limit: int = 8) -> list[tuple[int, str, str, int]]:
        available = AVAILABLE.label("available")
        rows = self.session.execute(
            select(Product.id, Product.name, Product.sku, available)
            .join(Product.inventory)
            .where(Product.is_active.is_(True), AVAILABLE <= LOW_STOCK_LIMIT)
            .order_by(available, Product.name)
            .limit(limit)
        ).all()
        return [(i, n, s, int(a)) for i, n, s, a in rows]

    def recent_orders(self, limit: int = 6) -> list[tuple[Order, str | None]]:
        rows = self.session.execute(
            select(Order, User.full_name)
            .outerjoin(User, User.id == Order.user_id)
            .order_by(Order.created_at.desc(), Order.id.desc())
            .limit(limit)
        ).all()
        return [(o, name) for o, name in rows]

    # ---------- products ----------

    def product_page(
        self,
        *,
        q: str | None,
        category: str | None,
        status: ProductStatusFilter,
        stock: StockFilter,
        sort: ProductSortKey,
        page: int,
        page_size: int,
    ) -> tuple[list[Product], int]:
        stmt: Select = select(Product).join(Product.category).join(Product.brand).join(Product.inventory)
        for term in (q or "").split():
            stmt = stmt.where(_contains(term, Product.name, Product.sku, Brand.name))
        if category:
            stmt = stmt.where(Category.slug == category)
        if status != "all":
            stmt = stmt.where(Product.is_active.is_(status == "active"))
        if stock == "low":
            stmt = stmt.where(AVAILABLE > 0, AVAILABLE <= LOW_STOCK_LIMIT)
        elif stock == "out":
            stmt = stmt.where(AVAILABLE <= 0)
        order = {
            "updated": (Product.updated_at.desc(), Product.id.desc()),
            "name": (Product.name, Product.id),
            "price_asc": (Product.price, Product.id),
            "price_desc": (Product.price.desc(), Product.id),
            "stock": (AVAILABLE, Product.id),
        }[sort]
        total = self.session.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        items = self.session.scalars(stmt.order_by(*order).limit(page_size).offset((page - 1) * page_size)).unique().all()
        return list(items), int(total)

    def product(self, product_id: int) -> Product | None:
        return self.session.get(Product, product_id)

    def product_by_slug(self, slug: str) -> Product | None:
        return self.session.scalar(select(Product).where(Product.slug == slug))

    def product_by_sku(self, sku: str) -> Product | None:
        return self.session.scalar(select(Product).where(Product.sku == sku))

    def brand_by_name(self, name: str) -> Brand | None:
        return self.session.scalar(select(Brand).where(Brand.name == name))  # case-insensitive collation

    def brand_slug_taken(self, slug: str) -> bool:
        return self.session.scalar(select(func.count(Brand.id)).where(Brand.slug == slug)) > 0

    def category_by_slug(self, slug: str) -> Category | None:
        return self.session.scalar(select(Category).where(Category.slug == slug))

    def brands(self) -> list[tuple[str, int]]:
        rows = self.session.execute(
            select(Brand.name, func.count(Product.id))
            .outerjoin(Product, Product.brand_id == Brand.id)
            .group_by(Brand.name)
            .order_by(Brand.name)
        ).all()
        return [(n, int(c)) for n, c in rows]

    def categories(self) -> list[tuple[Category, int]]:
        rows = self.session.execute(
            select(Category, func.count(Product.id))
            .outerjoin(Product, Product.category_id == Category.id)
            .group_by(Category.id)
            .order_by(Category.position, Category.name)
        ).all()
        return [(c, int(n)) for c, n in rows]

    # ---------- orders ----------

    def order_page(self, *, q: str | None, status: str | None, page: int, page_size: int) -> tuple[list[tuple[Order, str | None]], int]:
        stmt = select(Order, User.full_name).outerjoin(User, User.id == Order.user_id)
        if status:
            stmt = stmt.where(Order.status == OrderStatus(status))
        for term in (q or "").split():
            stmt = stmt.where(_contains(term, Order.order_number, Order.contact_email, User.full_name))
        total = self.session.scalar(select(func.count()).select_from(stmt.with_only_columns(Order.id).subquery())) or 0
        rows = self.session.execute(
            stmt.options(selectinload(Order.items))
            .order_by(Order.created_at.desc(), Order.id.desc())
            .limit(page_size)
            .offset((page - 1) * page_size)
        ).all()
        return [(o, name) for o, name in rows], int(total)

    # ---------- customers ----------

    def customer_page(self, *, q: str | None, role: str | None, page: int, page_size: int) -> tuple[list[tuple[User, int, Decimal]], int]:
        sales = (
            select(
                Order.user_id.label("user_id"),
                func.count(Order.id).label("orders"),
                func.sum(Order.grand_total).label("spent"),
            )
            .where(SOLD, Order.user_id.is_not(None))
            .group_by(Order.user_id)
            .subquery()
        )
        stmt = (
            select(User, func.coalesce(sales.c.orders, 0), func.coalesce(sales.c.spent, ZERO))
            .join(User.role)
            .outerjoin(sales, sales.c.user_id == User.id)
        )
        if role:
            stmt = stmt.where(Role.name == role)
        for term in (q or "").split():
            stmt = stmt.where(_contains(term, User.full_name, User.email, User.phone))
        total = self.session.scalar(select(func.count()).select_from(stmt.with_only_columns(User.id).subquery())) or 0
        rows = self.session.execute(
            stmt.order_by(User.created_at.desc(), User.id.desc()).limit(page_size).offset((page - 1) * page_size)
        ).all()
        return [(u, int(n), Decimal(s)) for u, n, s in rows], int(total)

    def user(self, user_id: int) -> User | None:
        return self.session.get(User, user_id)
