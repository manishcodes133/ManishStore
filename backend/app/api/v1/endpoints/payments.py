"""Payments: starting a Cashfree payment, syncing it, and the webhook Cashfree calls."""

import json
import logging
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Request, status
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from app.api.deps import CsrfProtected, CurrentUser, DbSession
from app.integrations import cashfree
from app.integrations.cache import invalidate_catalog
from app.integrations.rate_limit import rate_limit
from app.schemas.commerce import OrderOut
from app.schemas.common import ErrorResponse
from app.schemas.payments import PaymentStartOut
from app.services.checkout_service import CheckoutService
from app.services.payment_service import PaymentService

logger = logging.getLogger(__name__)

router = APIRouter(tags=["Payments"])
OrderNumber = Annotated[str, Path(pattern=r"^[A-Z0-9-]{6,24}$")]


@router.post(
    "/orders/{order_number}/payment",
    response_model=PaymentStartOut,
    responses={404: {"model": ErrorResponse}, 409: {"model": ErrorResponse}, 503: {"model": ErrorResponse}},
    dependencies=[CsrfProtected, Depends(rate_limit("payment", limit=10, window_seconds=60))],
    summary="Start paying for an order with Cashfree (a new attempt each time)",
)
def start_payment(order_number: OrderNumber, user: CurrentUser, db: DbSession) -> PaymentStartOut:
    started = PaymentService(db).start(user, order_number)
    return PaymentStartOut(
        order_number=started.order_number,
        amount=started.amount,
        payment_session_id=started.payment_session_id,
        environment=started.environment,
    )


@router.post(
    "/orders/{order_number}/payment/sync",
    response_model=OrderOut,
    responses={404: {"model": ErrorResponse}},
    dependencies=[CsrfProtected],
    summary="Check Cashfree for this order's payment now (used when the customer returns from the payment page)",
)
def sync_payment(order_number: OrderNumber, user: CurrentUser, db: DbSession) -> OrderOut:
    changed = PaymentService(db).sync(user, order_number)
    if changed:
        invalidate_catalog()
    return CheckoutService(db).get_order(user, order_number)


def _process_webhook(db, payload: dict) -> bool:
    return PaymentService(db).handle_webhook(payload)


@router.post(
    "/payments/cashfree/webhook",
    responses={401: {"model": ErrorResponse}},
    summary="Cashfree payment notifications (signed; not for browsers)",
)
async def cashfree_webhook(request: Request, db: DbSession) -> JSONResponse:
    raw = await request.body()
    # Verify the exact bytes Cashfree signed; re-serialised JSON would not match.
    if not cashfree.verify_webhook(raw, request.headers.get("x-webhook-timestamp"), request.headers.get("x-webhook-signature")):
        logger.warning("Rejected a Cashfree webhook with an invalid signature")
        return JSONResponse(status_code=status.HTTP_401_UNAUTHORIZED, content={"detail": "Invalid signature.", "code": "invalid_signature"})
    try:
        payload = json.loads(raw)
    except ValueError:
        return JSONResponse(status_code=status.HTTP_400_BAD_REQUEST, content={"detail": "Invalid JSON.", "code": "invalid_json"})
    changed = await run_in_threadpool(_process_webhook, db, payload)
    if changed:
        invalidate_catalog()
    return JSONResponse(status_code=status.HTTP_200_OK, content={"status": "ok"})
