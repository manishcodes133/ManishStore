"""Online payments with Cashfree.

An order becomes PAID only when a payment is confirmed, either by a signed Cashfree webhook or by the
server asking Cashfree directly (sync). Both feed `record`, which is idempotent: a repeated or
out-of-order event changes nothing, and the amount must match the order total or nothing is settled.

Each attempt gets its own Cashfree order id ("<order number>-<attempt>"), so a failed attempt can be
retried without reusing a dead payment session.
"""

import logging
import re
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.clock import utcnow
from app.core.config import get_settings
from app.core.errors import ConflictError, NotFoundError
from app.integrations import cashfree
from app.models import Order, Payment, PaymentEvent, User
from app.models.enums import OrderStatus, PaymentStatus
from app.repositories.commerce_repository import OrderRepository

logger = logging.getLogger(__name__)

PAYABLE = (OrderStatus.PENDING_PAYMENT, OrderStatus.PAYMENT_FAILED)
OPEN_PAYMENT = (PaymentStatus.CREATED, PaymentStatus.PENDING)
OUTCOME_SUCCESS, OUTCOME_FAILED, OUTCOME_PENDING = "success", "failed", "pending"


@dataclass(frozen=True)
class PaymentStart:
    order_number: str
    amount: Decimal
    payment_session_id: str
    environment: str


def outcome_for(provider_status: str | None) -> str:
    """Maps Cashfree's payment_status to our outcome. Anything not final stays pending."""
    status = (provider_status or "").upper()
    if status == "SUCCESS":
        return OUTCOME_SUCCESS
    if status in ("FAILED", "CANCELLED"):
        return OUTCOME_FAILED
    return OUTCOME_PENDING


def _method_name(value: Any) -> str | None:
    # Cashfree sends the method as an object such as {"upi": {...}}; the key is the method name.
    if isinstance(value, dict) and value:
        return str(next(iter(value)))[:32]
    if isinstance(value, str):
        return value[:32]
    return None


def _phone_digits(phone: str) -> str:
    return re.sub(r"\D", "", phone)[-10:]


class PaymentService:
    def __init__(self, session: Session):
        self.session = session
        self.orders = OrderRepository(session)

    # ---------- starting a payment ----------

    def start(self, user: User, order_number: str) -> PaymentStart:
        order = self.orders.get_for_user(order_number, user.id, for_update=True)
        if order is None:
            raise NotFoundError("Order not found.", code="order_not_found")
        if order.status not in PAYABLE:
            raise ConflictError("This order isn't waiting for payment.", code="order_not_payable")

        provider = cashfree.client()  # raises PaymentsUnavailableError when keys aren't configured
        settings = get_settings()
        attempt = self.session.scalar(select(func.count()).select_from(Payment).where(Payment.order_id == order.id)) + 1
        provider_order_id = f"{order.order_number}-{attempt}"
        created = provider.create_order(
            order_id=provider_order_id,
            amount=order.grand_total,
            currency=order.currency,
            customer_id=f"cust_{user.id}",
            customer_phone=_phone_digits(order.contact_phone),
            customer_email=order.contact_email,
            return_url=f"{settings.site_url}/orders/{order.order_number}?payment=return",
            notify_url=f"{settings.public_api_url}{settings.api_prefix}/payments/cashfree/webhook",
        )
        self.session.add(
            Payment(
                order_id=order.id,
                provider="cashfree",
                provider_order_id=provider_order_id,
                amount=order.grand_total,
                currency=order.currency,
                status=PaymentStatus.CREATED,
            )
        )
        self.session.flush()
        return PaymentStart(
            order_number=order.order_number,
            amount=order.grand_total,
            payment_session_id=created.payment_session_id,
            environment=provider.environment,
        )

    # ---------- confirmed payments ----------

    def record(
        self,
        provider_order_id: str,
        *,
        outcome: str,
        cf_payment_id: str | None,
        amount: Decimal,
        method: str | None,
        message: str | None,
    ) -> bool:
        """Applies one payment event. Returns True when stock was consumed (the storefront should refresh)."""
        payment = self.session.scalar(
            select(Payment).where(Payment.provider == "cashfree", Payment.provider_order_id == provider_order_id).with_for_update()
        )
        if payment is None:
            logger.warning("Payment event for an unknown Cashfree order %s", provider_order_id)
            return False
        order = self.session.get(Order, payment.order_id, with_for_update=True)
        if amount != order.grand_total:
            logger.error(
                "Payment %s is for %s but order %s totals %s; not settling",
                provider_order_id,
                amount,
                order.order_number,
                order.grand_total,
            )
            return False

        if outcome == OUTCOME_SUCCESS:
            return self._succeed(payment, order, cf_payment_id, method)
        if outcome == OUTCOME_FAILED:
            if payment.status is PaymentStatus.SUCCESS:
                return False
            payment.status = PaymentStatus.FAILED
            payment.provider_payment_id = cf_payment_id or payment.provider_payment_id
            payment.failure_reason = (message or "Payment failed.")[:255]
            if order.status is OrderStatus.PENDING_PAYMENT:
                order.status = OrderStatus.PAYMENT_FAILED
            return False
        # Still in progress, or the customer left the payment page: the order stays unpaid.
        if payment.status is PaymentStatus.CREATED:
            payment.status = PaymentStatus.PENDING
        return False

    def _succeed(self, payment: Payment, order: Order, cf_payment_id: str | None, method: str | None) -> bool:
        if payment.status is PaymentStatus.SUCCESS:
            return False  # a repeated webhook or a sync that already settled this payment
        payment.status = PaymentStatus.SUCCESS
        payment.provider_payment_id = cf_payment_id
        payment.payment_method = method
        payment.failure_reason = None
        if order.status not in PAYABLE:
            if order.status is OrderStatus.CANCELLED:
                # The customer paid after cancelling. Stock was already released, so this needs a refund.
                logger.error("Payment %s succeeded for cancelled order %s: refund required", cf_payment_id, order.order_number)
            return False

        product_ids = sorted({i.product_id for i in order.items if i.product_id is not None})
        self.orders.lock_inventory(product_ids)
        for item in order.items:
            if item.product_id is not None and not self.orders.consume_reserved(item.product_id, item.quantity):
                logger.error("No reserved stock for product %s on order %s", item.product_id, order.order_number)
        order.status = OrderStatus.PAID
        order.paid_at = utcnow()
        return True

    def handle_webhook(self, payload: dict[str, Any]) -> bool:
        """Handles one verified webhook. Each distinct event is stored once; a redelivery is ignored."""
        data = payload.get("data") or {}
        order_data = data.get("order") or {}
        payment_data = data.get("payment") or {}
        provider_order_id = order_data.get("order_id")
        if not provider_order_id or not payment_data:
            return False  # not a payment event we act on
        try:
            amount = Decimal(str(payment_data["payment_amount"]))
        except (KeyError, ArithmeticError, ValueError):
            logger.warning("Cashfree webhook for %s has no usable amount", provider_order_id)
            return False
        cf_payment_id = str(payment_data["cf_payment_id"]) if payment_data.get("cf_payment_id") else None
        event_type = str(payload.get("type") or "UNKNOWN")[:64]
        event_key = f"{event_type}:{provider_order_id}:{cf_payment_id}:{payment_data.get('payment_status')}"[:128]
        if self.session.scalar(select(PaymentEvent.id).where(PaymentEvent.event_key == event_key)) is not None:
            return False  # redelivered: already handled

        changed = self.record(
            provider_order_id,
            outcome=outcome_for(payment_data.get("payment_status")),
            cf_payment_id=cf_payment_id,
            amount=amount,
            method=_method_name(payment_data.get("payment_method")),
            message=payment_data.get("payment_message"),
        )
        payment_id = self.session.scalar(
            select(Payment.id).where(Payment.provider == "cashfree", Payment.provider_order_id == provider_order_id)
        )
        self.session.add(
            PaymentEvent(
                provider="cashfree",
                event_key=event_key,
                event_type=event_type,
                payment_id=payment_id,
                payload=payload,
                processed_at=utcnow(),
            )
        )
        self.session.flush()
        return changed

    def sync(self, user: User, order_number: str) -> bool:
        """Asks Cashfree about this order's open payments, for when a webhook is late or was never delivered."""
        order = self.orders.get_for_user(order_number, user.id)
        if order is None:
            raise NotFoundError("Order not found.", code="order_not_found")
        open_payments = [p for p in order.payments if p.status in OPEN_PAYMENT]
        if not open_payments:
            return False
        provider = cashfree.client()
        changed = False
        for payment in open_payments:
            for attempt in provider.get_payments(payment.provider_order_id):
                cf_payment_id = str(attempt["cf_payment_id"]) if attempt.get("cf_payment_id") else None
                changed |= self.record(
                    payment.provider_order_id,
                    outcome=outcome_for(attempt.get("payment_status")),
                    cf_payment_id=cf_payment_id,
                    amount=Decimal(str(attempt.get("payment_amount", "0"))),
                    method=_method_name(attempt.get("payment_method")),
                    message=attempt.get("payment_message"),
                )
        return changed
