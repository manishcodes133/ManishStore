"""Cashfree Payments: create a payment order, read its payments, and verify webhook signatures.

Money is sent as decimal rupees ("1499.00"). Each Cashfree call has a timeout; a failed call raises
PaymentProviderError, and the order stays unpaid so the customer can try again.
"""

import base64
import hashlib
import hmac
import logging
import time
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

import httpx

from app.core.config import get_settings
from app.core.errors import AppError

logger = logging.getLogger(__name__)

WEBHOOK_TOLERANCE_SECONDS = 300  # reject webhooks whose timestamp is more than five minutes old


class PaymentsUnavailableError(AppError):
    status_code = 503
    code = "payments_unavailable"


class PaymentProviderError(AppError):
    status_code = 502
    code = "payment_provider_error"


@dataclass(frozen=True)
class ProviderOrder:
    order_id: str
    payment_session_id: str


class CashfreeClient:
    def __init__(self, timeout: float = 10.0) -> None:
        settings = get_settings()
        self.base_url = settings.cashfree_base_url
        self.environment = settings.cashfree_env
        self._headers = {
            "x-client-id": settings.cashfree_app_id,
            "x-client-secret": settings.cashfree_secret_key.get_secret_value(),
            "x-api-version": settings.cashfree_api_version,
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        self._timeout = timeout

    def _request(self, method: str, path: str, body: dict[str, Any] | None = None) -> Any:
        try:
            response = httpx.request(method, f"{self.base_url}{path}", headers=self._headers, json=body, timeout=self._timeout)
        except httpx.HTTPError as exc:
            logger.warning("Cashfree %s %s failed", method, path, exc_info=True)
            raise PaymentProviderError("The payment provider didn't respond. Please try again.") from exc
        if response.status_code >= 400:
            logger.warning("Cashfree %s %s returned %s: %s", method, path, response.status_code, response.text[:300])
            raise PaymentProviderError("The payment provider couldn't process this request. Please try again.")
        return response.json()

    def create_order(
        self,
        *,
        order_id: str,
        amount: Decimal,
        currency: str,
        customer_id: str,
        customer_phone: str,
        customer_email: str,
        return_url: str,
        notify_url: str,
    ) -> ProviderOrder:
        body = {
            "order_id": order_id,
            "order_amount": float(amount),
            "order_currency": currency,
            "customer_details": {"customer_id": customer_id, "customer_phone": customer_phone, "customer_email": customer_email},
            "order_meta": {"return_url": return_url, "notify_url": notify_url},
        }
        data = self._request("POST", "/orders", body)
        return ProviderOrder(order_id=data["order_id"], payment_session_id=data["payment_session_id"])

    def get_payments(self, order_id: str) -> list[dict[str, Any]]:
        return self._request("GET", f"/orders/{order_id}/payments") or []


def client() -> CashfreeClient:
    """The Cashfree client, or PaymentsUnavailableError when the keys aren't configured."""
    if not get_settings().payments_configured:
        raise PaymentsUnavailableError("Online payments aren't available right now.")
    return CashfreeClient()


def webhook_signature(raw_body: bytes, timestamp: str, secret: str) -> str:
    """Cashfree signs timestamp + raw body with HMAC-SHA256 and sends it base64-encoded."""
    digest = hmac.new(secret.encode(), timestamp.encode() + raw_body, hashlib.sha256).digest()
    return base64.b64encode(digest).decode()


def verify_webhook(raw_body: bytes, timestamp: str | None, signature: str | None) -> bool:
    secret = get_settings().cashfree_secret_key.get_secret_value()
    if not secret or not timestamp or not signature:
        return False
    try:
        sent_at = int(timestamp)
    except ValueError:
        return False
    if abs(time.time() - sent_at) > WEBHOOK_TOLERANCE_SECONDS:
        return False
    return hmac.compare_digest(webhook_signature(raw_body, timestamp, secret), signature)
