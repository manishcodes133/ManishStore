from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Path, Query

from app.api.deps import DbSession
from app.core.config import get_settings
from app.integrations.cache import read_through
from app.schemas.catalog import ProductListOut, ProductOut, ProductSort
from app.schemas.common import ApiModel, ErrorResponse
from app.services.catalog_service import CatalogService, ListQuery

router = APIRouter(prefix="/products", tags=["Catalogue"])
settings = get_settings()


class RelatedProducts(ApiModel):
    """Cache wrapper: the cache stores one JSON object per entry."""

    items: list[ProductOut]


Slug = Annotated[str, Path(pattern=r"^[a-z0-9-]{1,120}$", description="Product slug")]


@router.get("", response_model=ProductListOut, summary="List products with filters, sorting, facets and pagination")
def list_products(
    db: DbSession,
    q: Annotated[str | None, Query(max_length=100, description="Search terms; every word must match")] = None,
    category: Annotated[str | None, Query(max_length=64, description="Category slug")] = None,
    brand: Annotated[list[str], Query(max_length=20, description="Brand name; repeat for several")] = [],  # noqa: B006
    min_price: Annotated[Decimal | None, Query(ge=0, max_digits=10, decimal_places=2)] = None,
    max_price: Annotated[Decimal | None, Query(ge=0, max_digits=10, decimal_places=2)] = None,
    in_stock: Annotated[bool, Query(description="Only products with available stock")] = False,
    on_sale: Annotated[bool, Query(description="Only products marked down from a compare-at price")] = False,
    featured: Annotated[bool, Query()] = False,
    slug: Annotated[list[str], Query(max_length=48, description="Restrict to these slugs (e.g. recently viewed)")] = [],  # noqa: B006
    sort: Annotated[ProductSort, Query()] = ProductSort.FEATURED,
    page: Annotated[int, Query(ge=1, le=10_000)] = 1,
    page_size: Annotated[int, Query(ge=1, le=settings.max_page_size)] = settings.default_page_size,
) -> ProductListOut:
    query = ListQuery(
        q=q,
        category=category,
        brands=tuple(b[:64] for b in brand),
        min_price=min_price,
        max_price=max_price,
        in_stock=in_stock,
        on_sale=on_sale,
        featured=featured,
        slugs=tuple(s[:120] for s in slug),
        sort=sort,
        page=page,
        page_size=page_size,
    )
    return read_through(ProductListOut, "products", repr(query), lambda: CatalogService(db).list_products(query))


@router.get("/{slug}", response_model=ProductOut, responses={404: {"model": ErrorResponse}}, summary="Get one product")
def get_product(slug: Slug, db: DbSession) -> ProductOut:
    return read_through(ProductOut, "product", slug, lambda: CatalogService(db).get_product(slug))


@router.get(
    "/{slug}/related",
    response_model=list[ProductOut],
    responses={404: {"model": ErrorResponse}},
    summary="Products in the same category, then the same brand",
)
def related_products(slug: Slug, db: DbSession, limit: Annotated[int, Query(ge=1, le=12)] = 4) -> list[ProductOut]:
    cached = read_through(
        RelatedProducts, "related", f"{slug}:{limit}", lambda: RelatedProducts(items=CatalogService(db).related_products(slug, limit))
    )
    return cached.items
