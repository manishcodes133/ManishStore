"""Cashfree payments: starting an attempt, webhooks (signed, idempotent, amount-checked) and the sync fallback.

Cashfree itself is replaced by a fake, but webhook signatures are real HMACs over the exact bytes sent.
"""

import json
import time
import uuid

import pytest
from pydantic import SecretStr
from sqlalchemy import select

from app.core.config import get_settings
from app.integrations import cache, cashfree
from app.models import Payment, PaymentEvent
from app.models.enums import PaymentStatus
from app.tests.conftest import API

SECRET = "test-cashfree-secret"
WEBHOOK = f"{API}/payments/cashfree/webhook"
LAPTOP = "examplebrand-14-inch-laptop-core-i5"
ADDRESS = {
    "fullName": "Asha Verma",
    "phone": "9876543210",
    "line1": "12 MG Road",
    "city": "Bengaluru",
    "state": "Karnataka",
    "postalCode": "560001",
}


class FakeCashfree:
    environment = "sandbox"

    def __init__(self) -> None:
        self.created: list[dict] = []
        self.payments: dict[str, list[dict]] = {}

    def create_order(self, **kwargs) -> cashfree.ProviderOrder:
        self.created.append(kwargs)
        return cashfree.ProviderOrder(order_id=kwargs["order_id"], payment_session_id=f"session_{len(self.created)}")

    def get_payments(self, order_id: str) -> list[dict]:
        return self.payments.get(order_id, [])


@pytest.fixture
def cf(monkeypatch) -> FakeCashfree:
    fake = FakeCashfree()
    real = get_settings()
    monkeypatch.setattr(
        cashfree, "get_settings", lambda: real.model_copy(update={"cashfree_app_id": "test-app", "cashfree_secret_key": SecretStr(SECRET)})
    )
    monkeypatch.setattr(cashfree, "client", lambda: fake)
    return fake


def signed_post(client, body: dict | bytes, *, timestamp: str | None = None, secret: str = SECRET):
    raw = body if isinstance(body, bytes) else json.dumps(body).encode()
    ts = timestamp or str(int(time.time()))
    headers = {
        "Content-Type": "application/json",
        "x-webhook-timestamp": ts,
        "x-webhook-signature": cashfree.webhook_signature(raw, ts, secret),
    }
    return client.post(WEBHOOK, content=raw, headers=headers)


def event(
    order_id: str,
    *,
    status: str = "SUCCESS",
    amount: str,
    cf_id: str = "cf_1",
    method: dict | None = None,
    kind: str = "PAYMENT_SUCCESS_WEBHOOK",
) -> dict:
    return {
        "type": kind,
        "data": {
            "order": {"order_id": order_id, "order_amount": amount},
            "payment": {
                "cf_payment_id": cf_id,
                "payment_status": status,
                "payment_amount": amount,
                "payment_method": method or {"upi": {"channel": "collect"}},
                "payment_message": "Payment failed at bank" if status == "FAILED" else None,
            },
        },
    }


@pytest.fixture
def shopper(register):
    return register()["user"]


def pending_order(client, product, qty: int = 1) -> dict:
    client.post(f"{API}/cart/items", json={"productId": product.id, "quantity": qty})
    response = client.post(f"{API}/checkout", json={"shippingAddress": ADDRESS}, headers={"Idempotency-Key": str(uuid.uuid4())})
    assert response.status_code == 201, response.text
    return response.json()


def start(client, number: str):
    return client.post(f"{API}/orders/{number}/payment")


def status_of(client, number: str) -> str:
    return client.get(f"{API}/orders/{number}").json()["status"]


def stock(db, product):
    db.expire_all()
    return product.inventory.quantity, product.inventory.reserved


# ---------- starting a payment ----------


def test_start_opens_a_cashfree_session_for_the_order(client, db, shopper, product, cf):
    laptop = product(LAPTOP)
    order = pending_order(client, laptop)
    response = start(client, order["orderNumber"])
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["paymentSessionId"] == "session_1" and body["environment"] == "sandbox"
    assert float(body["amount"]) == order["grandTotal"]

    sent = cf.created[0]
    assert sent["order_id"] == f"{order['orderNumber']}-1"
    assert sent["customer_phone"] == "9876543210" and sent["customer_id"] == f"cust_{shopper['id']}"
    assert sent["return_url"].endswith(f"/orders/{order['orderNumber']}?payment=return")
    assert sent["notify_url"].endswith(f"{API}/payments/cashfree/webhook")

    db.expire_all()
    payment = db.scalar(select(Payment).where(Payment.provider_order_id == sent["order_id"]))
    assert payment.status is PaymentStatus.CREATED
    assert status_of(client, order["orderNumber"]) == "pending_payment"


def test_each_attempt_gets_a_new_provider_order(client, product, shopper, cf):
    order = pending_order(client, product(LAPTOP))
    start(client, order["orderNumber"])
    second = start(client, order["orderNumber"]).json()
    assert second["paymentSessionId"] == "session_2"
    assert [c["order_id"] for c in cf.created] == [f"{order['orderNumber']}-1", f"{order['orderNumber']}-2"]


def test_payments_are_off_without_keys(client, product, shopper):
    order = pending_order(client, product(LAPTOP))
    response = start(client, order["orderNumber"])
    assert response.status_code == 503 and response.json()["code"] == "payments_unavailable"


def test_a_paid_order_cannot_be_paid_again(client, product, shopper, cf):
    order = pending_order(client, product(LAPTOP))
    start(client, order["orderNumber"])
    signed_post(client, event(f"{order['orderNumber']}-1", amount=str(order["grandTotal"])))
    response = start(client, order["orderNumber"])
    assert response.status_code == 409 and response.json()["code"] == "order_not_payable"


# ---------- webhooks ----------


def test_signed_success_marks_the_order_paid_and_takes_the_stock(client, db, product, shopper, cf, fake_redis):
    laptop = product(LAPTOP)
    order = pending_order(client, laptop, qty=2)
    start(client, order["orderNumber"])
    before = stock(db, laptop)

    response = signed_post(client, event(f"{order['orderNumber']}-1", amount=str(order["grandTotal"]), method={"card": {}}))
    assert response.status_code == 200 and response.json() == {"status": "ok"}

    body = client.get(f"{API}/orders/{order['orderNumber']}").json()
    assert body["status"] == "paid" and body["paidAt"] is not None
    quantity, reserved = stock(db, laptop)
    assert (quantity, reserved) == (before[0] - 2, before[1] - 2)
    payment = db.scalar(select(Payment).where(Payment.provider_order_id == f"{order['orderNumber']}-1"))
    assert payment.status is PaymentStatus.SUCCESS and payment.payment_method == "card" and payment.provider_payment_id == "cf_1"
    assert cache.VERSION_KEY in fake_redis.values  # the storefront is refreshed (best sellers changed)


def test_a_redelivered_webhook_changes_nothing(client, db, product, shopper, cf):
    laptop = product(LAPTOP)
    order = pending_order(client, laptop)
    start(client, order["orderNumber"])
    payload = event(f"{order['orderNumber']}-1", amount=str(order["grandTotal"]))
    signed_post(client, payload)
    after_first = stock(db, laptop)

    assert signed_post(client, payload).status_code == 200
    assert stock(db, laptop) == after_first
    assert db.scalar(select(PaymentEvent.id).where(PaymentEvent.event_type == "PAYMENT_SUCCESS_WEBHOOK")) is not None
    count = len(db.scalars(select(PaymentEvent).where(PaymentEvent.payment_id.is_not(None))).all())
    assert count == 1


def test_a_bad_signature_is_refused(client, product, shopper, cf):
    order = pending_order(client, product(LAPTOP))
    start(client, order["orderNumber"])
    raw = json.dumps(event(f"{order['orderNumber']}-1", amount=str(order["grandTotal"]))).encode()
    ts = str(int(time.time()))
    wrong = signed_post(client, raw, secret="not-the-secret")
    assert wrong.status_code == 401 and wrong.json()["code"] == "invalid_signature"
    assert status_of(client, order["orderNumber"]) == "pending_payment"
    assert client.post(WEBHOOK, content=raw, headers={"x-webhook-timestamp": ts}).status_code == 401  # no signature at all


def test_a_changed_body_fails_the_signature(client, product, shopper, cf):
    order = pending_order(client, product(LAPTOP))
    start(client, order["orderNumber"])
    raw = json.dumps(event(f"{order['orderNumber']}-1", amount=str(order["grandTotal"]))).encode()
    ts = str(int(time.time()))
    signature = cashfree.webhook_signature(raw, ts, SECRET)
    tampered = raw.replace(str(order["grandTotal"]).encode(), b"1.00")
    response = client.post(WEBHOOK, content=tampered, headers={"x-webhook-timestamp": ts, "x-webhook-signature": signature})
    assert response.status_code == 401
    assert status_of(client, order["orderNumber"]) == "pending_payment"


def test_an_old_webhook_is_refused(client, product, shopper, cf):
    order = pending_order(client, product(LAPTOP))
    start(client, order["orderNumber"])
    old = str(int(time.time()) - 3600)
    response = signed_post(client, event(f"{order['orderNumber']}-1", amount=str(order["grandTotal"])), timestamp=old)
    assert response.status_code == 401


def test_an_amount_mismatch_is_not_settled(client, product, shopper, cf):
    order = pending_order(client, product(LAPTOP))
    start(client, order["orderNumber"])
    response = signed_post(client, event(f"{order['orderNumber']}-1", amount="1.00"))
    assert response.status_code == 200
    assert status_of(client, order["orderNumber"]) == "pending_payment"


def test_a_failed_payment_can_be_retried(client, db, product, shopper, cf):
    laptop = product(LAPTOP)
    order = pending_order(client, laptop)
    start(client, order["orderNumber"])
    signed_post(
        client,
        event(f"{order['orderNumber']}-1", status="FAILED", amount=str(order["grandTotal"]), kind="PAYMENT_FAILED_WEBHOOK", cf_id="cf_bad"),
    )
    assert status_of(client, order["orderNumber"]) == "payment_failed"
    db.expire_all()
    failed = db.scalar(select(Payment).where(Payment.provider_order_id == f"{order['orderNumber']}-1"))
    assert failed.status is PaymentStatus.FAILED and failed.failure_reason == "Payment failed at bank"

    retry = start(client, order["orderNumber"])
    assert retry.status_code == 200 and retry.json()["paymentSessionId"] == "session_2"
    signed_post(client, event(f"{order['orderNumber']}-2", amount=str(order["grandTotal"]), cf_id="cf_good"))
    assert status_of(client, order["orderNumber"]) == "paid"


def test_a_failed_payment_order_can_be_cancelled(client, db, product, shopper, cf):
    laptop = product(LAPTOP)
    order = pending_order(client, laptop)
    start(client, order["orderNumber"])
    signed_post(client, event(f"{order['orderNumber']}-1", status="FAILED", amount=str(order["grandTotal"]), kind="PAYMENT_FAILED_WEBHOOK"))
    response = client.post(f"{API}/orders/{order['orderNumber']}/cancel")
    assert response.status_code == 200 and response.json()["status"] == "cancelled"


def test_user_dropped_keeps_the_order_unpaid(client, db, product, shopper, cf):
    order = pending_order(client, product(LAPTOP))
    start(client, order["orderNumber"])
    signed_post(
        client,
        event(f"{order['orderNumber']}-1", status="USER_DROPPED", amount=str(order["grandTotal"]), kind="PAYMENT_USER_DROPPED_WEBHOOK"),
    )
    assert status_of(client, order["orderNumber"]) == "pending_payment"
    db.expire_all()
    payment = db.scalar(select(Payment).where(Payment.provider_order_id == f"{order['orderNumber']}-1"))
    assert payment.status is PaymentStatus.PENDING


def test_success_after_cancellation_stays_cancelled(client, db, product, shopper, cf):
    laptop = product(LAPTOP)
    order = pending_order(client, laptop)
    start(client, order["orderNumber"])
    client.post(f"{API}/orders/{order['orderNumber']}/cancel")
    released = stock(db, laptop)

    signed_post(client, event(f"{order['orderNumber']}-1", amount=str(order["grandTotal"])))
    assert status_of(client, order["orderNumber"]) == "cancelled"  # the money needs a refund, the order doesn't come back
    assert stock(db, laptop) == released


def test_unknown_or_irrelevant_events_are_ignored(client, db, product, shopper, cf):
    order = pending_order(client, product(LAPTOP))
    assert signed_post(client, event("NOT-A-KNOWN-ORDER-9", amount="1.00")).status_code == 200
    assert signed_post(client, {"type": "REFUND_STATUS_WEBHOOK", "data": {}}).status_code == 200
    assert status_of(client, order["orderNumber"]) == "pending_payment"


def test_invalid_json_with_a_valid_signature_is_a_bad_request(client, cf):
    response = signed_post(client, b"{not json")
    assert response.status_code == 400 and response.json()["code"] == "invalid_json"


# ---------- sync (the server asks Cashfree) ----------


def test_sync_settles_a_payment_the_webhook_missed(client, db, product, shopper, cf):
    laptop = product(LAPTOP)
    order = pending_order(client, laptop)
    start(client, order["orderNumber"])
    cf.payments[f"{order['orderNumber']}-1"] = [
        {"cf_payment_id": "cf_77", "payment_status": "SUCCESS", "payment_amount": order["grandTotal"], "payment_method": {"netbanking": {}}}
    ]
    response = client.post(f"{API}/orders/{order['orderNumber']}/payment/sync")
    assert response.status_code == 200 and response.json()["status"] == "paid"


def test_sync_without_a_payment_leaves_the_order_alone(client, product, shopper, cf):
    order = pending_order(client, product(LAPTOP))
    start(client, order["orderNumber"])
    response = client.post(f"{API}/orders/{order['orderNumber']}/payment/sync")
    assert response.status_code == 200 and response.json()["status"] == "pending_payment"


def test_sync_is_private_to_the_buyer(client, product, shopper, register, cf):
    order = pending_order(client, product(LAPTOP))
    register()  # another customer
    assert client.post(f"{API}/orders/{order['orderNumber']}/payment/sync").status_code == 404
