"""Pricing, coupons, checkout and orders.

The backend is the only pricing authority: totals are recomputed from the database on every
quote and at checkout. Anything the browser shows is a preview.
"""

import secrets
from dataclasses import dataclass
from datetime import UTC
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.clock import utcnow
from app.core.config import get_settings
from app.core.errors import ConflictError, NotFoundError, UnprocessableError
from app.models import Address, Coupon, Order, OrderItem, User
from app.models.enums import DiscountType, OrderStatus
from app.models.types import ZERO
from app.repositories.commerce_repository import CartRepository, CouponRepository, OrderRepository
from app.repositories.user_repository import AddressRepository
from app.schemas.commerce import (
    AddressIn,
    AddressOut,
    AppliedCouponOut,
    CheckoutIn,
    CouponIn,
    CouponOut,
    OrderItemOut,
    OrderOut,
    OrderSummaryOut,
    QuoteOut,
)
from app.services.cart_service import CartOwner, CartService, line_limit

CENT = Decimal("0.01")
ORDER_NUMBER_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O or 1/I, so numbers read clearly on the phone


def money(value: Decimal) -> Decimal:
    return Decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class Totals:
    subtotal: Decimal
    discount: Decimal
    shipping: Decimal
    grand_total: Decimal


def compute_totals(subtotal: Decimal, coupon: Coupon | None) -> Totals:
    settings = get_settings()
    subtotal = money(subtotal)
    discount = ZERO
    if coupon is not None:
        percent = coupon.discount_type is DiscountType.PERCENT
        discount = money(subtotal * Decimal(coupon.value) / 100) if percent else money(coupon.value)
        if coupon.max_discount_amount is not None:
            discount = min(discount, money(coupon.max_discount_amount))
        discount = min(discount, subtotal)
    after_discount = subtotal - discount
    shipping = ZERO if subtotal == ZERO or after_discount >= settings.free_shipping_threshold else money(settings.shipping_fee)
    return Totals(subtotal=subtotal, discount=discount, shipping=shipping, grand_total=after_discount + shipping)


def _naive_utc(value):
    return value.astimezone(UTC).replace(tzinfo=None) if value is not None and value.tzinfo else value


class CouponService:
    def __init__(self, session: Session):
        self.coupons = CouponRepository(session)

    def validate(self, code: str, subtotal: Decimal, user_id: int, *, for_update: bool = False) -> Coupon:
        """The coupon, if it can be used on this subtotal by this user; otherwise UnprocessableError with a reason."""
        coupon = self.coupons.get_by_code(code.strip().upper())
        if coupon is not None and for_update:  # lock only a row that exists (no gap locks)
            coupon = self.coupons.get(coupon.id, for_update=True)
        now = utcnow()
        if coupon is None or not coupon.is_active:
            raise UnprocessableError("This coupon code isn't valid.", code="coupon_invalid")
        if coupon.starts_at and now < coupon.starts_at:
            raise UnprocessableError("This coupon isn't active yet.", code="coupon_not_started")
        if coupon.ends_at and now >= coupon.ends_at:
            raise UnprocessableError("This coupon has expired.", code="coupon_expired")
        if coupon.usage_limit is not None and coupon.used_count >= coupon.usage_limit:
            raise UnprocessableError("This coupon has reached its usage limit.", code="coupon_exhausted")
        if coupon.per_user_limit is not None and self.coupons.uses_by_user(coupon.id, user_id) >= coupon.per_user_limit:
            raise UnprocessableError("You've already used this coupon.", code="coupon_already_used")
        if subtotal < coupon.min_order_amount:
            short = money(Decimal(coupon.min_order_amount) - subtotal)
            raise UnprocessableError(f"Add ₹{short:,.2f} more to your cart to use this coupon.", code="coupon_min_order")
        return coupon

    def list(self) -> list[CouponOut]:
        return [CouponOut.model_validate(c) for c in self.coupons.list()]

    def create(self, data: CouponIn) -> CouponOut:
        if data.discount_type == DiscountType.PERCENT and data.value > 100:
            raise UnprocessableError("A percentage discount can't exceed 100.", code="coupon_value_invalid")
        starts_at, ends_at = _naive_utc(data.starts_at), _naive_utc(data.ends_at)
        if starts_at and ends_at and ends_at <= starts_at:
            raise UnprocessableError("The end time must be after the start time.", code="coupon_window_invalid")
        if self.coupons.get_by_code(data.code):
            raise ConflictError("A coupon with this code already exists.", code="coupon_code_taken")
        coupon = self.coupons.add(
            Coupon(
                code=data.code,
                description=data.description,
                discount_type=DiscountType(data.discount_type),
                value=data.value,
                min_order_amount=data.min_order_amount,
                max_discount_amount=data.max_discount_amount,
                usage_limit=data.usage_limit,
                per_user_limit=data.per_user_limit,
                starts_at=starts_at,
                ends_at=ends_at,
                is_active=data.is_active,
            )
        )
        return CouponOut.model_validate(coupon)


def to_order_out(order: Order) -> OrderOut:
    return OrderOut(
        order_number=order.order_number,
        status=order.status.value,
        currency=order.currency,
        subtotal=order.subtotal,
        discount_total=order.discount_total,
        shipping_total=order.shipping_total,
        grand_total=order.grand_total,
        coupon_code=order.coupon_code,
        contact_email=order.contact_email,
        contact_phone=order.contact_phone,
        shipping_address=order.shipping_address,
        items=[
            OrderItemOut(
                product_id=i.product_id,
                product_name=i.product_name,
                sku=i.sku,
                unit_price=i.unit_price,
                quantity=i.quantity,
                line_total=i.line_total,
            )
            for i in sorted(order.items, key=lambda i: i.id)
        ],
        created_at=order.created_at,
        paid_at=order.paid_at,
        cancelled_at=order.cancelled_at,
    )


def _address_snapshot(a: AddressIn) -> dict:
    return {
        "fullName": a.full_name,
        "phone": a.phone,
        "line1": a.line1,
        "line2": a.line2 or None,
        "city": a.city,
        "state": a.state,
        "postalCode": a.postal_code,
        "country": "IN",
    }


def cancel_unpaid(orders: OrderRepository, coupons: CouponRepository, order: Order) -> None:
    """Cancels a PENDING_PAYMENT order (the caller has locked it): releases its held stock and its coupon use."""
    product_ids = sorted({i.product_id for i in order.items if i.product_id is not None})
    orders.lock_inventory(product_ids)  # same lock order as checkout
    for item in order.items:
        if item.product_id is not None:
            orders.release_stock(item.product_id, item.quantity)
    if order.coupon_id is not None:
        coupons.release_use(order.coupon_id)
    order.status = OrderStatus.CANCELLED
    order.cancelled_at = utcnow()


class CheckoutService:
    def __init__(self, session: Session):
        self.session = session
        self.settings = get_settings()
        self.carts = CartRepository(session)
        self.cart_service = CartService(session)
        self.orders = OrderRepository(session)
        self.coupons = CouponRepository(session)
        self.coupon_service = CouponService(session)
        self.addresses = AddressRepository(session)

    # ---------- quote ----------

    def quote(self, user: User, coupon_code: str | None) -> QuoteOut:
        cart_out = self.cart_service.view(self.cart_service.find(CartOwner(user_id=user.id)))
        coupon = self.coupon_service.validate(coupon_code, cart_out.subtotal, user.id) if coupon_code else None
        totals = compute_totals(cart_out.subtotal, coupon)
        return QuoteOut(
            cart=cart_out,
            subtotal=totals.subtotal,
            discount_total=totals.discount,
            shipping_total=totals.shipping,
            grand_total=totals.grand_total,
            coupon=AppliedCouponOut(code=coupon.code, description=coupon.description) if coupon else None,
            free_shipping_threshold=self.settings.free_shipping_threshold,
        )

    # ---------- checkout ----------

    def _existing_for_key(self, key: str, user: User) -> Order | None:
        order = self.orders.get_by_idempotency_key(key)
        if order is not None and order.user_id != user.id:
            raise ConflictError("This checkout key was already used. Reload the page and try again.", code="idempotency_key_reused")
        return order

    def _new_order_number(self) -> str:
        for _ in range(5):
            number = f"MS{utcnow():%y%m%d}-" + "".join(secrets.choice(ORDER_NUMBER_ALPHABET) for _ in range(6))
            if not self.orders.number_exists(number):
                return number
        raise ConflictError("Could not allocate an order number. Please try again.", code="checkout_conflict")

    def checkout(self, user: User, data: CheckoutIn, idempotency_key: str) -> tuple[OrderOut, bool]:
        """Creates a PENDING_PAYMENT order from the user's cart. Returns (order, created).

        Retrying with the same Idempotency-Key returns the first order instead of creating another.
        Locks are taken in a fixed order (cart, stock rows by product id, coupon) so checkouts can't
        deadlock each other. Runs at READ COMMITTED, so each read sees what other checkouts committed.
        """
        if (order := self._existing_for_key(idempotency_key, user)) is not None:
            return to_order_out(order), False

        cart = self.carts.lock_for_user(user.id)  # one checkout at a time per customer
        # A retry of this same checkout may have finished while this request waited for the cart lock.
        if (order := self._existing_for_key(idempotency_key, user)) is not None:
            return to_order_out(order), False
        items = self.carts.lock_items(cart.id) if cart else []
        if not items:
            raise ConflictError("Your cart is empty.", code="cart_empty")

        stock = self.orders.lock_inventory(sorted(i.product_id for i in items))
        subtotal = ZERO
        for item in items:
            product = item.product
            if item.quantity > line_limit(product, self.settings.max_quantity_per_line) or item.product_id not in stock:
                raise ConflictError(
                    "Some items in your cart are no longer available in that quantity. Review your cart and try again.",
                    code="cart_changed",
                )
            subtotal += Decimal(product.price) * item.quantity

        coupon = self.coupon_service.validate(data.coupon_code, money(subtotal), user.id, for_update=True) if data.coupon_code else None
        totals = compute_totals(subtotal, coupon)

        address = _address_snapshot(data.shipping_address)
        order = Order(
            order_number=self._new_order_number(),
            user_id=user.id,
            status=OrderStatus.PENDING_PAYMENT,
            currency="INR",
            subtotal=totals.subtotal,
            discount_total=totals.discount,
            shipping_total=totals.shipping,
            grand_total=totals.grand_total,
            coupon_id=coupon.id if coupon else None,
            coupon_code=coupon.code if coupon else None,
            contact_email=user.email,
            contact_phone=data.shipping_address.phone,
            shipping_address=address,
            billing_address=address,
            idempotency_key=idempotency_key,
        )
        for item in items:
            product = item.product
            # Held until payment succeeds, fails or the order is cancelled. Atomic, so never oversold.
            if not self.orders.reserve_stock(item.product_id, item.quantity):
                raise ConflictError(
                    "Some items in your cart are no longer available in that quantity. Review your cart and try again.",
                    code="cart_changed",
                )
            order.items.append(
                OrderItem(
                    product_id=product.id,
                    product_name=product.name,
                    sku=product.sku,
                    unit_price=product.price,
                    quantity=item.quantity,
                    line_total=money(Decimal(product.price) * item.quantity),
                )
            )
        if coupon is not None and not self.coupons.claim_use(coupon.id):
            raise UnprocessableError("This coupon has reached its usage limit.", code="coupon_exhausted")

        try:
            self.orders.add(order)
        except IntegrityError as exc:
            raise ConflictError("Checkout could not be completed. Please try again.", code="checkout_conflict") from exc

        cart.items.clear()
        if data.save_address:
            self._remember_address(user, data.shipping_address)
        self.session.flush()
        return to_order_out(order), True

    def _remember_address(self, user: User, a: AddressIn) -> None:
        fields = ("full_name", "phone", "line1", "line2", "city", "state", "postal_code")
        wanted = {f: getattr(a, f) or None for f in fields}
        self.addresses.clear_default(user.id)
        for existing in self.addresses.list_for_user(user.id):
            if {f: getattr(existing, f) or None for f in fields} == wanted:
                existing.is_default = True
                return
        self.addresses.add(Address(user_id=user.id, is_default=True, country="IN", **wanted))

    def addresses_for(self, user: User) -> list[AddressOut]:
        return [AddressOut.model_validate(a) for a in self.addresses.list_for_user(user.id)]

    # ---------- orders ----------

    def list_orders(self, user: User) -> list[OrderSummaryOut]:
        return [
            OrderSummaryOut(
                order_number=o.order_number,
                status=o.status.value,
                item_count=sum(i.quantity for i in o.items),
                grand_total=o.grand_total,
                currency=o.currency,
                created_at=o.created_at,
            )
            for o in self.orders.list_for_user(user.id)
        ]

    def get_order(self, user: User, order_number: str) -> OrderOut:
        order = self.orders.get_for_user(order_number, user.id)
        if order is None:
            raise NotFoundError("Order not found.", code="order_not_found")
        return to_order_out(order)

    def cancel_order(self, user: User, order_number: str) -> OrderOut:
        """Cancels an unpaid order: releases its reserved stock and gives back its coupon use."""
        order = self.orders.get_for_user(order_number, user.id, for_update=True)
        if order is None:
            raise NotFoundError("Order not found.", code="order_not_found")
        if order.status is not OrderStatus.PENDING_PAYMENT:
            raise ConflictError("Only orders awaiting payment can be cancelled here.", code="order_not_cancellable")

        cancel_unpaid(self.orders, self.coupons, order)
        self.session.flush()
        return to_order_out(order)
