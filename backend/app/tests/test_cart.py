"""Server-side carts: guests, limits, live pricing, and merging a guest cart at sign-in."""

from decimal import Decimal

from app.tests.conftest import API

LAPTOP = "examplebrand-14-inch-laptop-core-i5"
PHONE = "techgadget-6-2-inch-smartphone-128gb"
WATCH = "fittech-smartwatch-1-3-inch-amoled"


def add(client, product_id: int, quantity: int = 1):
    return client.post(f"{API}/cart/items", json={"productId": product_id, "quantity": quantity})


def test_empty_cart_for_new_guest(client):
    assert client.get(f"{API}/cart").json() == {"items": [], "itemCount": 0, "subtotal": 0.0, "currency": "INR", "maxQuantityPerLine": 10}
    assert client.cookies.get("ms_cart") is None  # reading never creates a cart


def test_guest_cart_lifecycle(client, csrf, product):
    laptop, phone = product(LAPTOP), product(PHONE)
    response = add(client, laptop.id, 2)
    assert response.status_code == 200
    assert client.cookies.get("ms_cart")
    add(client, phone.id)
    body = client.get(f"{API}/cart").json()
    assert [(line["slug"], line["quantity"]) for line in body["items"]] == [(LAPTOP, 2), (PHONE, 1)]
    assert body["itemCount"] == 3 and body["subtotal"] == 84999 * 2 + 42499
    line = body["items"][0]
    assert line["lineTotal"] == 169998.0 and line["maxQuantity"] == 10 and line["hasIssue"] is False and line["image"]

    assert client.put(f"{API}/cart/items/{laptop.id}", json={"quantity": 1}).json()["itemCount"] == 2
    assert client.delete(f"{API}/cart/items/{phone.id}").json()["itemCount"] == 1
    assert client.delete(f"{API}/cart").json()["items"] == []


def test_cart_writes_need_csrf(client, product):
    response = add(client, product(LAPTOP).id)
    assert response.status_code == 403 and response.json()["code"] == "csrf_failed"


def test_quantities_are_capped_by_line_limit_and_stock(client, db, csrf, product):
    watch = product(WATCH)  # 20 in stock, per-line cap is 10
    assert add(client, watch.id, 7).json()["items"][0]["quantity"] == 7
    assert add(client, watch.id, 7).json()["items"][0]["quantity"] == 10  # topped up to the cap, not 14
    watch.inventory.reserved = watch.inventory.quantity - 3  # only 3 left to sell
    db.flush()
    line = client.get(f"{API}/cart").json()["items"][0]
    assert line["maxQuantity"] == 3 and line["hasIssue"] is True
    assert client.put(f"{API}/cart/items/{watch.id}", json={"quantity": 9}).json()["items"][0]["quantity"] == 3
    assert add(client, watch.id, 1).json()["items"][0]["quantity"] == 3  # adding never lowers or exceeds


def test_out_of_stock_and_unknown_products(client, db, csrf, product):
    phone = product(PHONE)
    phone.inventory.reserved = phone.inventory.quantity
    db.flush()
    response = add(client, phone.id)
    assert response.status_code == 409 and response.json()["code"] == "out_of_stock"
    assert add(client, 999_999).status_code == 404
    phone.is_active = False
    db.flush()
    assert add(client, phone.id).json()["code"] == "product_not_found"
    assert client.put(f"{API}/cart/items/{phone.id}", json={"quantity": 1}).json()["code"] == "not_in_cart"
    for bad in ({"productId": phone.id, "quantity": 0}, {"productId": 0}, {"productId": phone.id, "price": 1}):
        assert client.post(f"{API}/cart/items", json=bad).status_code == 422


def test_cart_always_shows_the_current_price(client, db, csrf, product):
    laptop = product(LAPTOP)
    add(client, laptop.id)
    laptop.price = Decimal("79999.00")
    db.flush()
    assert client.get(f"{API}/cart").json()["subtotal"] == 79999.0


def test_guest_cart_merges_into_account_at_sign_in(client, csrf, product, make_account, login):
    laptop, watch = product(LAPTOP), product(WATCH)
    user = make_account()
    login(user.email)
    add(client, laptop.id, 2)  # the account's own cart
    client.post(f"{API}/auth/logout")

    add(client, laptop.id, 9)  # as a guest
    add(client, watch.id, 1)
    assert login(user.email).status_code == 200
    assert client.cookies.get("ms_cart") is None
    body = client.get(f"{API}/cart").json()
    assert [(line["slug"], line["quantity"]) for line in body["items"]] == [(LAPTOP, 10), (WATCH, 1)]  # 2 + 9, capped at 10


def test_signed_in_carts_are_private(client, csrf, product, make_account, login):
    first, second = make_account(), make_account()
    login(first.email)
    add(client, product(LAPTOP).id)
    client.post(f"{API}/auth/logout")
    login(second.email)
    assert client.get(f"{API}/cart").json()["items"] == []
