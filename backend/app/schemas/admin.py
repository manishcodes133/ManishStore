"""Admin dashboard schemas: statistics, product, order and customer management, uploads."""

from datetime import date, datetime
from decimal import Decimal
from typing import Annotated

from pydantic import Field, StringConstraints, field_validator

from app.schemas.catalog import CategorySummaryOut
from app.schemas.commerce import OrderOut
from app.schemas.common import ApiInput, ApiModel, MoneyOut, Page, UtcDatetime

# ---------- dashboard ----------


class KpiOut(ApiModel):
    revenue: MoneyOut
    revenue_previous: MoneyOut
    orders: int
    orders_previous: int
    average_order_value: MoneyOut
    new_customers: int
    new_customers_previous: int
    awaiting_payment: int


class DailyPointOut(ApiModel):
    date: date
    revenue: MoneyOut
    orders: int


class StatusCountOut(ApiModel):
    status: str
    count: int


class TopProductOut(ApiModel):
    product_id: int | None
    name: str
    sku: str
    units: int
    revenue: MoneyOut


class LowStockOut(ApiModel):
    id: int
    name: str
    sku: str
    available: int


class RecentOrderOut(ApiModel):
    order_number: str
    customer: str
    grand_total: MoneyOut
    status: str
    created_at: UtcDatetime


class DashboardOut(ApiModel):
    days: int
    # Calendar days in the store's time zone (IST); revenue counts paid, processing, shipped and delivered orders.
    timezone: str
    kpis: KpiOut
    series: list[DailyPointOut]
    status_counts: list[StatusCountOut]
    top_products: list[TopProductOut]
    low_stock: list[LowStockOut]
    recent_orders: list[RecentOrderOut]


# ---------- products ----------


class AdminImageIO(ApiModel):
    url: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    alt: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    width: int = Field(ge=1, le=10_000)
    height: int = Field(ge=1, le=10_000)


class AdminSpecIO(ApiModel):
    label: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    value: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]


class AdminProductSummaryOut(ApiModel):
    id: int
    slug: str
    sku: str
    name: str
    brand: str
    category: CategorySummaryOut
    price: MoneyOut
    compare_at_price: MoneyOut | None
    quantity: int
    reserved: int
    available: int
    is_active: bool
    is_featured: bool
    image: str | None
    updated_at: UtcDatetime


class AdminProductOut(AdminProductSummaryOut):
    description: str
    highlights: list[str]
    specifications: list[AdminSpecIO]
    images: list[AdminImageIO]
    created_at: UtcDatetime


Slug = Annotated[
    str, StringConstraints(strip_whitespace=True, to_lower=True, min_length=1, max_length=120, pattern=r"^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$")
]
Sku = Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, min_length=1, max_length=32, pattern=r"^[A-Za-z0-9-]+$")]
Price = Annotated[Decimal, Field(ge=0, max_digits=10, decimal_places=2)]


class AdminProductIn(ApiInput):
    """The whole product, as the edit form sends it. Missing optional lists mean "none"."""

    name: str = Field(min_length=1, max_length=200)
    # Left out on create, it is derived from the name.
    slug: Slug | None = None
    sku: Sku
    brand: str = Field(min_length=1, max_length=100)
    category: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]
    price: Price
    compare_at_price: Price | None = None
    # Units on hand. Can't go below the units held by unpaid orders.
    quantity: int = Field(ge=0, le=1_000_000)
    description: str = Field(min_length=1, max_length=5000)
    highlights: list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]] = Field(
        default=[], max_length=8
    )
    specifications: list[AdminSpecIO] = Field(default=[], max_length=30)
    images: list[AdminImageIO] = Field(default=[], max_length=8)
    is_active: bool = True
    is_featured: bool = False


class AdminProductPatchIn(ApiInput):
    """Quick changes from the product table."""

    is_active: bool | None = None
    is_featured: bool | None = None
    quantity: int | None = Field(default=None, ge=0, le=1_000_000)


class BrandOut(ApiModel):
    name: str
    product_count: int


class AdminCategoryOut(ApiModel):
    slug: str
    name: str
    is_active: bool
    product_count: int


# ---------- orders ----------


class AdminOrderSummaryOut(ApiModel):
    order_number: str
    status: str
    customer_name: str
    contact_email: str
    item_count: int
    grand_total: MoneyOut
    created_at: UtcDatetime


class CustomerRefOut(ApiModel):
    id: int
    full_name: str
    email: str


class AdminOrderOut(OrderOut):
    customer: CustomerRefOut | None
    # Statuses this order can move to next, in the order the UI should offer them.
    next_statuses: list[str]


class OrderStatusIn(ApiInput):
    status: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=32)]


# ---------- customers ----------


class AdminCustomerOut(ApiModel):
    id: int
    full_name: str
    email: str
    phone: str | None
    role: str
    is_active: bool
    order_count: int
    total_spent: MoneyOut
    created_at: UtcDatetime
    last_login_at: UtcDatetime | None


class CustomerPatchIn(ApiInput):
    is_active: bool


# ---------- coupons ----------


class CouponPatchIn(ApiInput):
    """Changes to an existing coupon. Fields left out are unchanged; null clears a limit or end date."""

    is_active: bool | None = None
    description: str | None = Field(default=None, max_length=255)
    usage_limit: Annotated[int, Field(ge=1)] | None = None
    ends_at: datetime | None = None

    @field_validator("description")
    @classmethod
    def _blank_is_none(cls, value: str | None) -> str | None:
        return value or None


# ---------- uploads ----------


class UploadOut(ApiModel):
    url: str
    width: int
    height: int


AdminProductPage = Page[AdminProductSummaryOut]
AdminOrderPage = Page[AdminOrderSummaryOut]
AdminCustomerPage = Page[AdminCustomerOut]
