"""Cart, checkout, coupon and order schemas. Every amount is computed by the backend."""

from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import Field, StringConstraints

from app.schemas.common import ApiInput, ApiModel, MoneyOut, UtcDatetime

# ---------- cart ----------


class CartItemIn(ApiInput):
    product_id: int = Field(ge=1)
    quantity: int = Field(default=1, ge=1, le=100)


class CartQuantityIn(ApiInput):
    quantity: int = Field(ge=1, le=100)


class CartLineOut(ApiModel):
    product_id: int
    slug: str
    name: str
    brand: str
    image: str | None
    unit_price: MoneyOut
    compare_at_price: MoneyOut | None
    quantity: int
    line_total: MoneyOut
    # Most units this line may hold right now: min(available stock, per-line cap). 0 means unavailable.
    max_quantity: int
    # The line can't be bought as it is (product withdrawn, or less stock than the quantity).
    has_issue: bool


class CartOut(ApiModel):
    items: list[CartLineOut]
    item_count: int
    subtotal: MoneyOut
    currency: str = "INR"
    max_quantity_per_line: int


# ---------- addresses, quote, checkout ----------

PostalCode = Annotated[str, StringConstraints(pattern=r"^[1-9][0-9]{5}$")]  # Indian PIN code
Phone = Annotated[str, StringConstraints(pattern=r"^(\+91)?[6-9][0-9]{9}$")]  # Indian mobile number
CouponCode = Annotated[
    str, StringConstraints(strip_whitespace=True, to_upper=True, min_length=1, max_length=32, pattern=r"^[A-Za-z0-9_-]+$")
]


class AddressIn(ApiInput):
    full_name: str = Field(min_length=1, max_length=120)
    phone: Phone
    line1: str = Field(min_length=1, max_length=200)
    line2: str | None = Field(default=None, max_length=200)
    city: str = Field(min_length=1, max_length=100)
    state: str = Field(min_length=1, max_length=100)
    postal_code: PostalCode


class AddressOut(ApiModel):
    id: int
    full_name: str
    phone: str
    line1: str
    line2: str | None
    city: str
    state: str
    postal_code: str
    country: str
    is_default: bool


class QuoteIn(ApiInput):
    coupon_code: CouponCode | None = None


class AppliedCouponOut(ApiModel):
    code: str
    description: str | None


class QuoteOut(ApiModel):
    cart: CartOut
    subtotal: MoneyOut
    discount_total: MoneyOut
    shipping_total: MoneyOut
    grand_total: MoneyOut
    coupon: AppliedCouponOut | None
    free_shipping_threshold: MoneyOut
    currency: str = "INR"


class CheckoutIn(ApiInput):
    shipping_address: AddressIn
    coupon_code: CouponCode | None = None
    save_address: bool = True


# ---------- orders ----------


class OrderItemOut(ApiModel):
    product_id: int | None
    product_name: str
    sku: str
    unit_price: MoneyOut
    quantity: int
    line_total: MoneyOut


class OrderSummaryOut(ApiModel):
    order_number: str
    status: str
    item_count: int
    grand_total: MoneyOut
    currency: str
    created_at: UtcDatetime


class OrderOut(ApiModel):
    order_number: str
    status: str
    currency: str
    subtotal: MoneyOut
    discount_total: MoneyOut
    shipping_total: MoneyOut
    grand_total: MoneyOut
    coupon_code: str | None
    contact_email: str
    contact_phone: str
    shipping_address: dict
    items: list[OrderItemOut]
    created_at: UtcDatetime
    paid_at: UtcDatetime | None
    cancelled_at: UtcDatetime | None


# ---------- admin: coupons ----------


class CouponIn(ApiInput):
    code: CouponCode
    description: str | None = Field(default=None, max_length=255)
    discount_type: Annotated[str, StringConstraints(pattern=r"^(percent|fixed)$")]
    value: Annotated[Decimal, Field(gt=0, max_digits=10, decimal_places=2)]
    min_order_amount: Annotated[Decimal, Field(ge=0, max_digits=10, decimal_places=2)] = Decimal("0")
    max_discount_amount: Annotated[Decimal, Field(gt=0, max_digits=10, decimal_places=2)] | None = None
    usage_limit: Annotated[int, Field(ge=1)] | None = None
    per_user_limit: Annotated[int, Field(ge=1)] | None = None
    # Timezone-aware times are converted to UTC; naive times are taken as UTC.
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    is_active: bool = True


class CouponOut(ApiModel):
    id: int
    code: str
    description: str | None
    discount_type: str
    value: MoneyOut
    min_order_amount: MoneyOut
    max_discount_amount: MoneyOut | None
    usage_limit: int | None
    per_user_limit: int | None
    used_count: int
    starts_at: UtcDatetime | None
    ends_at: UtcDatetime | None
    is_active: bool
