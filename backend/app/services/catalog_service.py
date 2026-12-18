"""Catalogue use cases. Business rules live here; SQL lives in repositories; HTTP lives in routes."""

import math
from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.errors import NotFoundError
from app.models import Product
from app.repositories.product_repository import CategoryRepository, ProductFilters, ProductRepository
from app.schemas.catalog import (
    CategoryOut,
    CategorySummaryOut,
    FacetOption,
    ImageOut,
    PriceRange,
    ProductFacets,
    ProductListOut,
    ProductOut,
    ProductSort,
    RatingOut,
    SearchSuggestionsOut,
    SpecificationOut,
    SuggestedProduct,
)

MAX_TERMS = 8


def search_terms(q: str | None) -> tuple[str, ...]:
    """Same rule as the frontend: lower-cased whitespace-separated words, all of which must match."""
    return tuple(t for t in (q or "").lower().split() if t)[:MAX_TERMS]


@dataclass(frozen=True)
class ListQuery:
    q: str | None = None
    category: str | None = None
    brands: tuple[str, ...] = ()
    min_price: Decimal | None = None
    max_price: Decimal | None = None
    in_stock: bool = False
    on_sale: bool = False
    featured: bool = False
    slugs: tuple[str, ...] = ()
    sort: ProductSort = ProductSort.FEATURED
    page: int = 1
    page_size: int = 12

    def filters(self) -> ProductFilters:
        low, high = self.min_price, self.max_price
        if low is not None and high is not None and low > high:
            low, high = high, low  # tolerate reversed bounds, like the frontend parser
        return ProductFilters(
            q_terms=search_terms(self.q),
            category=self.category,
            brands=tuple(dict.fromkeys(b.strip() for b in self.brands if b.strip())),
            min_price=low,
            max_price=high,
            in_stock=self.in_stock,
            on_sale=self.on_sale,
            featured=self.featured,
            slugs=tuple(dict.fromkeys(self.slugs)),
        )


def to_product_out(p: Product, rating: tuple[float, int] | None = None) -> ProductOut:
    return ProductOut(
        id=p.id,
        slug=p.slug,
        sku=p.sku,
        name=p.name,
        brand=p.brand.name,
        category=CategorySummaryOut(slug=p.category.slug, name=p.category.name),
        price=p.price,
        compare_at_price=p.compare_at_price,
        currency=p.currency,
        stock=p.inventory.available if p.inventory else 0,
        description=p.description,
        highlights=list(p.highlights or []),
        specifications=[SpecificationOut(label=s.label, value=s.value) for s in p.specifications],
        images=[ImageOut(url=i.url, alt=i.alt_text, width=i.width, height=i.height) for i in p.images],
        rating=RatingOut(average=rating[0], count=rating[1]) if rating else None,
        is_featured=p.is_featured,
        created_at=p.created_at,
    )


class CatalogService:
    def __init__(self, session: Session):
        self.products = ProductRepository(session)
        self.categories = CategoryRepository(session)

    def _with_ratings(self, items: list[Product]) -> list[ProductOut]:
        ratings = self.products.ratings([p.id for p in items])
        return [to_product_out(p, ratings.get(p.id)) for p in items]

    def list_products(self, query: ListQuery) -> ProductListOut:
        filters = query.filters()
        items, total = self.products.list_page(filters, query.sort, query.page, query.page_size)
        brand_counts, price_range, in_stock_count, on_sale_count = self.products.facets(filters)
        return ProductListOut(
            items=self._with_ratings(items),
            page=query.page,
            page_size=query.page_size,
            total=total,
            total_pages=max(1, math.ceil(total / query.page_size)),
            facets=ProductFacets(
                brands=[FacetOption(value=name, label=name, count=count) for name, count in brand_counts],
                price_range=PriceRange(min=price_range[0], max=price_range[1]) if price_range else None,
                in_stock_count=in_stock_count,
                on_sale_count=on_sale_count,
            ),
        )

    def get_product(self, slug: str) -> ProductOut:
        product = self.products.get_by_slug(slug)
        if product is None:
            raise NotFoundError("Product not found.", code="product_not_found")
        return self._with_ratings([product])[0]

    def related_products(self, slug: str, limit: int) -> list[ProductOut]:
        product = self.products.get_by_slug(slug)
        if product is None:
            raise NotFoundError("Product not found.", code="product_not_found")
        return self._with_ratings(self.products.related(product, limit))

    def suggestions(self, q: str, limit: int) -> SearchSuggestionsOut:
        terms = search_terms(q)
        if not terms:
            return SearchSuggestionsOut(query=q, products=[], brands=[])
        products = self.products.suggest_products(terms, limit)
        return SearchSuggestionsOut(
            query=q,
            products=[
                SuggestedProduct(
                    id=p.id,
                    slug=p.slug,
                    name=p.name,
                    brand=p.brand.name,
                    price=p.price,
                    images=[ImageOut(url=i.url, alt=i.alt_text, width=i.width, height=i.height) for i in p.images[:1]],
                    category=CategorySummaryOut(slug=p.category.slug, name=p.category.name),
                )
                for p in products
            ],
            brands=[FacetOption(value=name, label=name, count=count) for name, count in self.products.suggest_brands(terms)],
        )

    def list_categories(self) -> list[CategoryOut]:
        return [
            CategoryOut(
                slug=c.slug,
                name=c.name,
                description=c.description,
                image=ImageOut(url=c.image_url or "", alt=c.image_alt or c.name, width=c.image_width or 1, height=c.image_height or 1),
                product_count=count,
                starting_price=low,
            )
            for c, count, low in self.categories.list_with_stats()
        ]
