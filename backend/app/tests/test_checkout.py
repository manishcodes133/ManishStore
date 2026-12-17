"""Quotes, coupons, checkout (stock reservation, idempotency) and orders."""

import uuid
from datetime import timedelta
from decimal import Decimal

import pytest
from sqlalchemy import select

from app.core.clock import utcnow
from app.models import Address, Coupon, Order
from app.models.enums import DiscountType
from app.tests.conftest import API

LAPTOP = "examplebrand-14-inch-laptop-core-i5"
PHONE = "techgadget-6-2-inch-smartphone-128gb"
SPEAKERS = "soundbeats-speakers"

ADDRESS = {
    "fullName": "Asha Verma",
    "phone": "9876543210",
    "line1": "12 MG Road",
    "line2": "Flat 4B",
    "city": "Bengaluru",
    "state": "Karnataka",
    "postalCode": "560001",
}


@pytest.fixture
def shopper(register):
    return register()["user"]


def add(client, product_id: int, quantity: int = 1):
    response = client.post(f"{API}/cart/items", json={"productId": product_id, "quantity": quantity})
    assert response.status_code == 200, response.text
    return response.json()


def checkout(client, key: str | None = None, **body):
    return client.post(f"{API}/checkout", json={"shippingAddress": ADDRESS, **body}, headers={"Idempotency-Key": key or str(uuid.uuid4())})


def quote(client, coupon: str | None = None):
    return client.post(f"{API}/checkout/quote", json={"couponCode": coupon} if coupon else {})


def test_checkout_requires_sign_in(client, csrf):
    assert quote(client).status_code == 401
    assert checkout(client).json()["code"] == "not_authenticated"
    assert client.get(f"{API}/orders").status_code == 401


def test_quote_shipping_rule(client, db, shopper, product):
    speakers = product(SPEAKERS)
    speakers.price = Decimal("499.00")
    db.flush()
    add(client, speakers.id)
    body = quote(client).json()
    assert (body["subtotal"], body["discountTotal"], body["shippingTotal"], body["grandTotal"]) == (499.0, 0.0, 99.0, 598.0)
    assert body["freeShippingThreshold"] == 999.0
    add(client, speakers.id)  # ₹998: still one rupee short
    assert quote(client).json()["shippingTotal"] == 99.0
    speakers.price = Decimal("499.50")  # ₹999 exactly: free
    db.flush()
    assert quote(client).json()["shippingTotal"] == 0.0


def test_percent_coupon_is_capped(client, shopper, product):
    add(client, product(LAPTOP).id)  # ₹84,999; 10% would be ₹8,499.90 but WELCOME10 caps at ₹2,000
    body = quote(client, "welcome10").json()
    assert body["coupon"]["code"] == "WELCOME10"
    assert (body["discountTotal"], body["grandTotal"]) == (2000.0, 82999.0)


def test_coupon_rules(client, db, shopper, product):
    speakers = product(SPEAKERS)
    speakers.price = Decimal("1500.00")
    db.flush()
    add(client, speakers.id)
    short = quote(client, "FLAT500")
    assert short.status_code == 422 and short.json() == {
        "detail": "Add ₹3,500.00 more to your cart to use this coupon.",
        "code": "coupon_min_order",
    }
    assert quote(client, "NOPE").json()["code"] == "coupon_invalid"

    db.add_all(
        [
            Coupon(code="OLD", discount_type=DiscountType.FIXED, value=Decimal("100"), ends_at=utcnow() - timedelta(days=1)),
            Coupon(code="SOON", discount_type=DiscountType.FIXED, value=Decimal("100"), starts_at=utcnow() + timedelta(days=1)),
            Coupon(code="GONE", discount_type=DiscountType.FIXED, value=Decimal("100"), usage_limit=5, used_count=5),
            Coupon(code="OFF", discount_type=DiscountType.FIXED, value=Decimal("100"), is_active=False),
            Coupon(code="HUGE", discount_type=DiscountType.FIXED, value=Decimal("99999")),
        ]
    )
    db.flush()
    assert quote(client, "OLD").json()["code"] == "coupon_expired"
    assert quote(client, "SOON").json()["code"] == "coupon_not_started"
    assert quote(client, "GONE").json()["code"] == "coupon_exhausted"
    assert quote(client, "OFF").json()["code"] == "coupon_invalid"
    huge = quote(client, "HUGE").json()  # a discount never exceeds the subtotal; shipping still applies
    assert (huge["discountTotal"], huge["shippingTotal"], huge["grandTotal"]) == (1500.0, 99.0, 99.0)
    assert quote(client, "bad code!").status_code == 422


def test_checkout_creates_order_and_reserves_stock(client, db, shopper, product):
    laptop, phone = product(LAPTOP), product(PHONE)
    add(client, laptop.id, 2)
    add(client, phone.id, 1)
    response = checkout(client, couponCode="flat500")
    assert response.status_code == 201, response.text
    order = response.json()
    assert order["status"] == "pending_payment"
    assert order["orderNumber"].startswith("MS")
    assert (order["subtotal"], order["discountTotal"], order["shippingTotal"], order["grandTotal"]) == (212497.0, 500.0, 0.0, 211997.0)
    assert order["couponCode"] == "FLAT500"
    assert order["contactEmail"] == shopper["email"] and order["contactPhone"] == "9876543210"
    assert order["shippingAddress"]["postalCode"] == "560001"
    assert [(i["sku"], i["quantity"], i["lineTotal"]) for i in order["items"]] == [(laptop.sku, 2, 169998.0), (phone.sku, 1, 42499.0)]

    db.expire_all()
    assert (laptop.inventory.reserved, phone.inventory.reserved) == (2, 1)
    assert db.scalar(select(Coupon).where(Coupon.code == "FLAT500")).used_count == 1
    assert client.get(f"{API}/cart").json()["items"] == []
    saved = client.get(f"{API}/account/addresses").json()
    assert len(saved) == 1 and saved[0]["isDefault"] and saved[0]["line1"] == "12 MG Road"

    assert [o["orderNumber"] for o in client.get(f"{API}/orders").json()] == [order["orderNumber"]]
    assert client.get(f"{API}/orders/{order['orderNumber']}").json() == order


def test_checkout_is_idempotent(client, db, shopper, product):
    add(client, product(LAPTOP).id)
    key = str(uuid.uuid4())
    first = checkout(client, key)
    retry = checkout(client, key)
    assert (first.status_code, retry.status_code) == (201, 200)
    assert retry.json() == first.json()
    assert db.scalar(select(Order).where(Order.idempotency_key == key)) is not None
    assert len(client.get(f"{API}/orders").json()) == 1
    db.expire_all()
    assert product(LAPTOP).inventory.reserved == 1  # reserved once, not twice


def test_idempotency_key_is_bound_to_its_user(client, shopper, register, product):
    add(client, product(LAPTOP).id)
    key = str(uuid.uuid4())
    assert checkout(client, key).status_code == 201
    client.post(f"{API}/auth/logout")
    register()
    add(client, product(PHONE).id)
    response = checkout(client, key)
    assert response.status_code == 409 and response.json()["code"] == "idempotency_key_reused"


def test_checkout_rejects_bad_requests(client, db, shopper, product):
    assert checkout(client).json()["code"] == "cart_empty"
    phone = product(PHONE)
    add(client, phone.id, 3)
    phone.inventory.reserved = phone.inventory.quantity - 2  # stock fell below the cart quantity
    db.flush()
    changed = checkout(client)
    assert changed.status_code == 409 and changed.json()["code"] == "cart_changed"
    db.expire_all()
    assert phone.inventory.reserved == phone.inventory.quantity - 2  # nothing was reserved

    no_key = client.post(f"{API}/checkout", json={"shippingAddress": ADDRESS})
    assert no_key.status_code == 422
    for bad in (
        {**ADDRESS, "postalCode": "012345"},
        {**ADDRESS, "phone": "12345"},
        {**ADDRESS, "city": ""},
    ):
        assert (
            client.post(f"{API}/checkout", json={"shippingAddress": bad}, headers={"Idempotency-Key": str(uuid.uuid4())}).status_code == 422
        )
    # The client can't send prices or totals: unknown fields are refused.
    forged = client.post(
        f"{API}/checkout", json={"shippingAddress": ADDRESS, "grandTotal": 1}, headers={"Idempotency-Key": str(uuid.uuid4())}
    )
    assert forged.status_code == 422


def test_checkout_uses_database_prices(client, db, shopper, product):
    laptop = product(LAPTOP)
    add(client, laptop.id)
    laptop.price = Decimal("80000.00")  # changed after it went into the cart
    db.flush()
    assert checkout(client).json()["grandTotal"] == 80000.0


def test_per_customer_coupon_limit(client, shopper, product):
    add(client, product(LAPTOP).id)
    assert checkout(client, couponCode="WELCOME10").status_code == 201
    add(client, product(PHONE).id)
    second = checkout(client, couponCode="WELCOME10")
    assert second.status_code == 422 and second.json()["code"] == "coupon_already_used"


def test_cancel_releases_stock_and_coupon(client, db, shopper, product):
    laptop = product(LAPTOP)
    add(client, laptop.id, 2)
    number = checkout(client, couponCode="WELCOME10").json()["orderNumber"]
    cancelled = client.post(f"{API}/orders/{number}/cancel")
    assert cancelled.status_code == 200 and cancelled.json()["status"] == "cancelled" and cancelled.json()["cancelledAt"]
    db.expire_all()
    assert laptop.inventory.reserved == 0
    assert db.scalar(select(Coupon).where(Coupon.code == "WELCOME10")).used_count == 0
    assert client.post(f"{API}/orders/{number}/cancel").json()["code"] == "order_not_cancellable"
    add(client, laptop.id)
    assert checkout(client, couponCode="WELCOME10").status_code == 201  # the coupon use was given back


def test_orders_are_private(client, shopper, register, product):
    add(client, product(LAPTOP).id)
    number = checkout(client).json()["orderNumber"]
    client.post(f"{API}/auth/logout")
    register()
    assert client.get(f"{API}/orders").json() == []
    assert client.get(f"{API}/orders/{number}").status_code == 404
    assert client.post(f"{API}/orders/{number}/cancel").status_code == 404


def test_saved_address_is_not_duplicated(client, db, shopper, product):
    for _ in range(2):
        add(client, product(LAPTOP).id)
        checkout(client)
    add(client, product(LAPTOP).id)
    checkout(client, saveAddress=False, shippingAddress={**ADDRESS, "line1": "Somewhere else"})
    assert len(db.scalars(select(Address).where(Address.user_id == shopper["id"])).all()) == 1
