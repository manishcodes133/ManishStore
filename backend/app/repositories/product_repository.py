"""All catalogue SQL lives here. Services call these methods; routes never touch the session directly."""

from collections.abc import Sequence
from dataclasses import dataclass, field
from decimal import Decimal

from sqlalchemy import ColumnElement, Select, case, func, or_, select
from sqlalchemy.orm import Session

from app.models import Brand, Category, Inventory, Order, OrderItem, Product, Review
from app.models.enums import SOLD_ORDER_STATUSES, ReviewStatus
from app.schemas.catalog import ProductSort


@dataclass(frozen=True)
class ProductFilters:
    q_terms: tuple[str, ...] = ()
    category: str | None = None
    brands: tuple[str, ...] = ()
    min_price: Decimal | None = None
    max_price: Decimal | None = None
    in_stock: bool = False
    on_sale: bool = False
    featured: bool = False
    slugs: tuple[str, ...] = field(default_factory=tuple)


AVAILABLE = Inventory.quantity - Inventory.reserved
ON_SALE = Product.compare_at_price > Product.price


def _base() -> Select:
    """Active products in active categories, joined to the tables filters need."""
    return (
        select(Product)
        .join(Product.category)
        .join(Product.brand)
        .join(Product.inventory)
        .where(Product.is_active.is_(True), Category.is_active.is_(True))
    )


def _term_matches(term: str, name_brand_only: bool) -> ColumnElement[bool]:
    # autoescape: a user typing "%" or "_" searches for those characters literally.
    fields = [Product.name, Brand.name] if name_brand_only else [Product.name, Brand.name, Category.name, Product.description]
    return or_(*(f.contains(term, autoescape=True) for f in fields))


def _scope(f: ProductFilters) -> list[ColumnElement[bool]]:
    """Search + category scope. Facets are computed over this, before brand/price/stock filters."""
    conditions = [_term_matches(t, name_brand_only=False) for t in f.q_terms]
    if f.category:
        conditions.append(Category.slug == f.category)
    if f.featured:
        conditions.append(Product.is_featured.is_(True))
    if f.slugs:
        conditions.append(Product.slug.in_(f.slugs))
    return conditions


def _refinements(f: ProductFilters) -> list[ColumnElement[bool]]:
    conditions: list[ColumnElement[bool]] = []
    if f.brands:
        conditions.append(Brand.name.in_(f.brands))  # collation is case-insensitive
    if f.min_price is not None:
        conditions.append(Product.price >= f.min_price)
    if f.max_price is not None:
        conditions.append(Product.price <= f.max_price)
    if f.in_stock:
        conditions.append(AVAILABLE > 0)
    if f.on_sale:
        conditions.append(ON_SALE)
    return conditions


def _units_sold():
    return (
        select(OrderItem.product_id, func.sum(OrderItem.quantity).label("units"))
        .join(Order, Order.id == OrderItem.order_id)
        .where(Order.status.in_(SOLD_ORDER_STATUSES), OrderItem.product_id.is_not(None))
        .group_by(OrderItem.product_id)
        .subquery()
    )


class ProductRepository:
    def __init__(self, session: Session):
        self.session = session

    def list_page(self, f: ProductFilters, sort: ProductSort, page: int, page_size: int) -> tuple[list[Product], int]:
        stmt = _base().where(*_scope(f), *_refinements(f))

        if sort is ProductSort.BEST_SELLING:
            sold = _units_sold()
            # Inner join: products that never sold are not "best sellers".
            stmt = stmt.join(sold, sold.c.product_id == Product.id).order_by(sold.c.units.desc(), Product.id)
        else:
            stmt = stmt.order_by(
                *{
                    ProductSort.FEATURED: (Product.is_featured.desc(), Product.id),
                    ProductSort.NEWEST: (Product.created_at.desc(), Product.id.desc()),
                    ProductSort.PRICE_ASC: (Product.price.asc(), Product.id),
                    ProductSort.PRICE_DESC: (Product.price.desc(), Product.id),
                    ProductSort.NAME_ASC: (Product.name.asc(), Product.id),
                }[sort]
            )

        total = self.session.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
        items = self.session.scalars(stmt.limit(page_size).offset((page - 1) * page_size)).unique().all()
        return list(items), total

    def facets(self, f: ProductFilters) -> tuple[list[tuple[str, int]], tuple[Decimal, Decimal] | None, int, int]:
        scoped = _base().where(*_scope(f)).with_only_columns(Product.id).subquery()
        in_scope = Product.id.in_(select(scoped.c.id))

        brand_rows = self.session.execute(
            select(Brand.name, func.count(Product.id)).join(Product.brand).where(in_scope).group_by(Brand.name).order_by(Brand.name)
        ).all()
        low, high, in_stock, on_sale = self.session.execute(
            select(
                func.min(Product.price),
                func.max(Product.price),
                func.sum(case((AVAILABLE > 0, 1), else_=0)),
                func.sum(case((ON_SALE, 1), else_=0)),
            )
            .join(Product.inventory)
            .where(in_scope)
        ).one()
        price_range = (low, high) if low is not None else None
        return [(name, count) for name, count in brand_rows], price_range, int(in_stock or 0), int(on_sale or 0)

    def get_by_slug(self, slug: str) -> Product | None:
        return self.session.scalars(_base().where(Product.slug == slug)).unique().one_or_none()

    def related(self, product: Product, limit: int) -> list[Product]:
        same_category = Product.category_id == product.category_id
        same_brand = Product.brand_id == product.brand_id
        score = case((same_category, 2), else_=0) + case((same_brand, 1), else_=0)
        stmt = _base().where(Product.id != product.id, or_(same_category, same_brand)).order_by(score.desc(), Product.id).limit(limit)
        return list(self.session.scalars(stmt).unique().all())

    def suggest_products(self, terms: Sequence[str], limit: int) -> list[Product]:
        stmt = (
            _base()
            .where(*(_term_matches(t, name_brand_only=True) for t in terms))
            .order_by(Product.is_featured.desc(), Product.id)
            .limit(limit)
        )
        return list(self.session.scalars(stmt).unique().all())

    def suggest_brands(self, terms: Sequence[str]) -> list[tuple[str, int]]:
        stmt = (
            select(Brand.name, func.count(Product.id))
            .join(Product, Product.brand_id == Brand.id)
            .join(Product.category)
            .where(Product.is_active.is_(True), Category.is_active.is_(True), *(Brand.name.contains(t, autoescape=True) for t in terms))
            .group_by(Brand.name)
            .order_by(Brand.name)
        )
        return [(name, count) for name, count in self.session.execute(stmt).all()]

    def ratings(self, product_ids: Sequence[int]) -> dict[int, tuple[float, int]]:
        """Average rating and count of approved reviews, for the given products only."""
        if not product_ids:
            return {}
        rows = self.session.execute(
            select(Review.product_id, func.avg(Review.rating), func.count(Review.id))
            .where(Review.product_id.in_(product_ids), Review.status == ReviewStatus.APPROVED)
            .group_by(Review.product_id)
        ).all()
        return {pid: (round(float(avg), 1), count) for pid, avg, count in rows}


class CategoryRepository:
    def __init__(self, session: Session):
        self.session = session

    def list_with_stats(self) -> list[tuple[Category, int, Decimal | None]]:
        stats = (
            select(Product.category_id, func.count(Product.id).label("n"), func.min(Product.price).label("low"))
            .where(Product.is_active.is_(True))
            .group_by(Product.category_id)
            .subquery()
        )
        stmt = (
            select(Category, func.coalesce(stats.c.n, 0), stats.c.low)
            .outerjoin(stats, stats.c.category_id == Category.id)
            .where(Category.is_active.is_(True))
            .order_by(Category.position, Category.name)
        )
        return [(c, int(n), low) for c, n, low in self.session.execute(stmt).all()]


__all__ = ["CategoryRepository", "ProductFilters", "ProductRepository"]
