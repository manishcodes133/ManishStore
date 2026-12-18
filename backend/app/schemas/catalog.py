from enum import StrEnum

from app.schemas.common import ApiModel, MoneyOut, Page, UtcDatetime


class ProductSort(StrEnum):
    FEATURED = "featured"
    NEWEST = "newest"
    PRICE_ASC = "price_asc"
    PRICE_DESC = "price_desc"
    NAME_ASC = "name_asc"
    BEST_SELLING = "best_selling"


class ImageOut(ApiModel):
    url: str
    alt: str
    width: int
    height: int


class CategorySummaryOut(ApiModel):
    slug: str
    name: str


class SpecificationOut(ApiModel):
    label: str
    value: str


class RatingOut(ApiModel):
    average: float
    count: int


class ProductOut(ApiModel):
    id: int
    slug: str
    sku: str
    name: str
    brand: str
    category: CategorySummaryOut
    price: MoneyOut
    compare_at_price: MoneyOut | None
    currency: str
    stock: int
    description: str
    highlights: list[str]
    specifications: list[SpecificationOut]
    images: list[ImageOut]
    rating: RatingOut | None
    is_featured: bool
    created_at: UtcDatetime


class FacetOption(ApiModel):
    value: str
    label: str
    count: int


class PriceRange(ApiModel):
    min: MoneyOut
    max: MoneyOut


class ProductFacets(ApiModel):
    brands: list[FacetOption]
    price_range: PriceRange | None
    in_stock_count: int
    on_sale_count: int


class ProductListOut(Page[ProductOut]):
    facets: ProductFacets


class CategoryOut(ApiModel):
    slug: str
    name: str
    description: str
    image: ImageOut
    product_count: int
    starting_price: MoneyOut | None


class SuggestedProduct(ApiModel):
    id: int
    slug: str
    name: str
    brand: str
    price: MoneyOut
    images: list[ImageOut]
    category: CategorySummaryOut


class SearchSuggestionsOut(ApiModel):
    query: str
    products: list[SuggestedProduct]
    brands: list[FacetOption]
