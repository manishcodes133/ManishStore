from typing import Annotated

from fastapi import APIRouter, Depends, Header, Path, Response, status

from app.api.deps import CsrfProtected, CurrentUser, DbSession
from app.integrations.cache import invalidate_catalog
from app.integrations.rate_limit import rate_limit
from app.schemas.commerce import CheckoutIn, OrderOut, OrderSummaryOut, QuoteIn, QuoteOut
from app.schemas.common import ErrorResponse
from app.services.checkout_service import CheckoutService

router = APIRouter(tags=["Checkout & orders"], dependencies=[CsrfProtected])

IdempotencyKey = Annotated[
    str,
    Header(
        alias="Idempotency-Key",
        pattern=r"^[A-Za-z0-9-]{16,64}$",
        description="A new random value (e.g. a UUID) per checkout attempt; resend the same value when retrying it.",
    ),
]
OrderNumber = Annotated[str, Path(pattern=r"^[A-Z0-9-]{6,24}$")]


@router.post(
    "/checkout/quote",
    response_model=QuoteOut,
    responses={422: {"model": ErrorResponse}},
    summary="Price the cart, optionally with a coupon. Nothing is reserved.",
)
def quote(payload: QuoteIn, user: CurrentUser, db: DbSession) -> QuoteOut:
    return CheckoutService(db).quote(user, payload.coupon_code)


@router.post(
    "/checkout",
    response_model=OrderOut,
    status_code=status.HTTP_201_CREATED,
    responses={
        200: {"model": OrderOut, "description": "Retry of a checkout that already created this order"},
        409: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
    summary="Turn the cart into an order awaiting payment, reserving its stock",
    dependencies=[Depends(rate_limit("checkout", limit=20, window_seconds=60))],
)
def checkout(payload: CheckoutIn, idempotency_key: IdempotencyKey, user: CurrentUser, response: Response, db: DbSession) -> OrderOut:
    order, created = CheckoutService(db).checkout(user, payload, idempotency_key)
    if created:
        invalidate_catalog()  # reserved stock changes what the storefront shows as available
    else:
        response.status_code = status.HTTP_200_OK
    return order


@router.get("/orders", response_model=list[OrderSummaryOut], summary="The signed-in user's orders, newest first")
def list_orders(user: CurrentUser, db: DbSession) -> list[OrderSummaryOut]:
    return CheckoutService(db).list_orders(user)


@router.get("/orders/{order_number}", response_model=OrderOut, responses={404: {"model": ErrorResponse}}, summary="One of your orders")
def get_order(order_number: OrderNumber, user: CurrentUser, db: DbSession) -> OrderOut:
    return CheckoutService(db).get_order(user, order_number)


@router.post(
    "/orders/{order_number}/cancel",
    response_model=OrderOut,
    responses={404: {"model": ErrorResponse}, 409: {"model": ErrorResponse}},
    summary="Cancel an order that is still awaiting payment",
)
def cancel_order(order_number: OrderNumber, user: CurrentUser, db: DbSession) -> OrderOut:
    order = CheckoutService(db).cancel_order(user, order_number)
    invalidate_catalog()  # released stock
    return order
