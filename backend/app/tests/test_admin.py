"""Admin API: access control, dashboard figures, product/order/customer/coupon management, uploads."""

import io
import re
from decimal import Decimal

import pytest
from PIL import Image
from starlette.applications import Starlette
from starlette.routing import Mount
from starlette.testclient import TestClient

from app.core.config import get_settings
from app.main import MediaFiles, app
from app.models.enums import OrderStatus, RoleName
from app.tests.conftest import API

ADMIN = f"{API}/admin"


@pytest.fixture
def as_admin(make_account, login):
    admin = make_account(RoleName.ADMIN)
    assert login(admin.email).status_code == 200
    return admin


def product_body(**overrides) -> dict:
    body = {
        "name": "Test Lamp",
        "sku": "ms-tst-0001",
        "brand": "Lumen Co",
        "category": "audio",
        "price": 1999,
        "quantity": 12,
        "description": "A lamp used by the admin tests.",
        "highlights": ["Warm light"],
        "specifications": [{"label": "Power", "value": "9 W"}],
        "images": [{"url": "/images/products/speakers.png", "alt": "Lamp", "width": 940, "height": 788}],
    }
    return body | overrides


# ---------- access control ----------


def _admin_routes():
    # From the OpenAPI schema, so routes added to the admin router later are checked automatically.
    for path, operations in app.openapi()["paths"].items():
        if path.startswith(ADMIN):
            for method in operations:
                yield method.upper(), re.sub(r"\{[^}]+\}", "1", path)


ADMIN_ROUTES = sorted(_admin_routes())


def test_every_admin_route_is_registered_for_the_check():
    assert len(ADMIN_ROUTES) >= 15


@pytest.mark.parametrize(("method", "path"), ADMIN_ROUTES)
def test_admin_routes_reject_signed_out_requests(client, csrf, method, path):
    assert client.request(method, path, json={}).status_code == 401


@pytest.mark.parametrize(("method", "path"), ADMIN_ROUTES)
def test_admin_routes_reject_customers(client, make_account, login, method, path):
    assert login(make_account(RoleName.CUSTOMER).email).status_code == 200
    response = client.request(method, path, json={})
    assert response.status_code == 403 and response.json()["code"] == "forbidden"


def test_admin_writes_still_need_the_csrf_header(client, as_admin):
    del client.headers["X-CSRF-Token"]
    assert client.post(f"{ADMIN}/coupons", json={}).json()["code"] == "csrf_failed"


# ---------- dashboard ----------


def test_dashboard_counts_only_sold_orders(client, as_admin, make_order):
    paid = make_order([("soundbeats-speakers", 2)], status=OrderStatus.PAID)
    paid.grand_total = Decimal("25498.00")
    make_order([("samsung-television", 1)], status=OrderStatus.CANCELLED).grand_total = Decimal("16999.00")
    make_order([("samsung-television", 1)], status=OrderStatus.PENDING_PAYMENT)

    body = client.get(f"{ADMIN}/dashboard", params={"days": 7}).json()
    assert body["kpis"]["revenue"] == 25498.0 and body["kpis"]["orders"] == 1
    assert body["kpis"]["averageOrderValue"] == 25498.0
    assert body["kpis"]["awaitingPayment"] == 1
    assert len(body["series"]) == 7 and sum(p["revenue"] for p in body["series"]) == 25498.0
    assert body["topProducts"][0] == {
        "productId": paid.items[0].product_id,
        "name": "Speakers",
        "sku": "MS-AUD-0005",
        "units": 2,
        "revenue": 25498.0,
    }
    assert {s["status"] for s in body["statusCounts"]} == {"paid", "cancelled", "pending_payment"}
    assert client.get(f"{ADMIN}/dashboard", params={"days": 12}).status_code == 422


# ---------- products ----------


def test_create_update_and_archive_a_product(client, as_admin):
    created = client.post(f"{ADMIN}/products", json=product_body())
    assert created.status_code == 201, created.text
    p = created.json()
    assert p["slug"] == "test-lamp" and p["sku"] == "MS-TST-0001" and p["brand"] == "Lumen Co" and p["available"] == 12
    assert client.get(f"{API}/products/test-lamp").json()["specifications"] == [{"label": "Power", "value": "9 W"}]

    updated = client.put(
        f"{ADMIN}/products/{p['id']}", json=product_body(price=1499, compareAtPrice=1999, specifications=[], highlights=[], isFeatured=True)
    ).json()
    assert updated["price"] == 1499.0 and updated["compareAtPrice"] == 1999.0 and updated["specifications"] == [] and updated["isFeatured"]

    assert client.patch(f"{ADMIN}/products/{p['id']}", json={"isActive": False}).json()["isActive"] is False
    assert client.get(f"{API}/products/test-lamp").status_code == 404
    archived = client.get(f"{ADMIN}/products", params={"status": "archived", "q": "lamp"}).json()
    assert [i["sku"] for i in archived["items"]] == ["MS-TST-0001"]


@pytest.mark.parametrize(
    ("overrides", "status", "code"),
    [
        ({"sku": "MS-CMP-0001"}, 409, "sku_taken"),
        ({"slug": "samsung-television"}, 409, "slug_taken"),
        ({"category": "nope"}, 422, "category_invalid"),
        ({"price": 2000, "compareAtPrice": 1500}, 422, "compare_at_invalid"),
        ({"images": [{"url": "https://evil.example/x.png", "alt": "x", "width": 1, "height": 1}]}, 422, "image_url_invalid"),
        ({"images": [{"url": "//evil.example/x.png", "alt": "x", "width": 1, "height": 1}]}, 422, "image_url_invalid"),
    ],
)
def test_product_validation(client, as_admin, overrides, status, code):
    response = client.post(f"{ADMIN}/products", json=product_body(**overrides))
    assert response.status_code == status and response.json()["code"] == code


def test_stock_cannot_drop_below_units_held_by_unpaid_orders(client, as_admin, product, db):
    tv = product("samsung-television")
    tv.inventory.reserved = 5
    db.flush()
    response = client.patch(f"{ADMIN}/products/{tv.id}", json={"quantity": 4})
    assert response.status_code == 409 and response.json()["code"] == "stock_below_reserved"
    assert client.patch(f"{ADMIN}/products/{tv.id}", json={"quantity": 5}).json()["available"] == 0


def test_product_filters(client, as_admin, product, db):
    product("samsung-television").inventory.quantity = 3
    product("fittech-smartwatch-1-3-inch-amoled").inventory.quantity = 0
    db.flush()
    low = client.get(f"{ADMIN}/products", params={"stock": "low"}).json()["items"]
    out = client.get(f"{ADMIN}/products", params={"stock": "out"}).json()["items"]
    assert [p["slug"] for p in low] == ["samsung-television"]
    assert [p["slug"] for p in out] == ["fittech-smartwatch-1-3-inch-amoled"]
    assert {c["slug"] for c in client.get(f"{ADMIN}/categories").json()} >= {"audio", "tv-video"}


# ---------- orders ----------


@pytest.fixture
def pending_order(make_order, product, db):
    """An unpaid order for 2 speakers, with its stock held the way checkout holds it."""
    order = make_order([("soundbeats-speakers", 2)], status=OrderStatus.PENDING_PAYMENT)
    product("soundbeats-speakers").inventory.reserved = 2
    db.flush()
    return order


def stock(product, slug):
    inv = product(slug).inventory
    return inv.quantity, inv.reserved


def test_marking_paid_turns_held_units_into_sales(client, as_admin, pending_order, product, db):
    before, _ = stock(product, "soundbeats-speakers")
    body = client.post(f"{ADMIN}/orders/{pending_order.order_number}/status", json={"status": "paid"}).json()
    assert body["status"] == "paid" and body["paidAt"] and body["nextStatuses"] == ["processing", "refunded"]
    db.expire_all()
    assert stock(product, "soundbeats-speakers") == (before - 2, 0)


def test_cancelling_releases_held_units(client, as_admin, pending_order, product, db):
    before, _ = stock(product, "soundbeats-speakers")
    assert client.post(f"{ADMIN}/orders/{pending_order.order_number}/status", json={"status": "cancelled"}).json()["status"] == "cancelled"
    db.expire_all()
    assert stock(product, "soundbeats-speakers") == (before, 0)


def test_refund_before_shipping_restocks(client, as_admin, pending_order, product, db):
    before, _ = stock(product, "soundbeats-speakers")
    for status in ("paid", "processing", "refunded"):
        assert client.post(f"{ADMIN}/orders/{pending_order.order_number}/status", json={"status": status}).status_code == 200
    db.expire_all()
    assert stock(product, "soundbeats-speakers") == (before, 0)


def test_invalid_transitions_are_refused(client, as_admin, pending_order):
    url = f"{ADMIN}/orders/{pending_order.order_number}/status"
    response = client.post(url, json={"status": "shipped"})
    assert response.status_code == 409 and response.json()["code"] == "status_transition_invalid"
    assert client.post(url, json={"status": "payment_failed"}).status_code == 409
    assert client.post(url, json={"status": "lost"}).json()["code"] == "status_invalid"
    assert client.post(f"{ADMIN}/orders/NOPE/status", json={"status": "paid"}).status_code == 404


def test_order_list_filters(client, as_admin, pending_order, make_order):
    make_order([("samsung-television", 1)], status=OrderStatus.DELIVERED)
    body = client.get(f"{ADMIN}/orders", params={"status": "pending_payment"}).json()
    assert [o["orderNumber"] for o in body["items"]] == [pending_order.order_number]
    assert body["items"][0]["itemCount"] == 2
    assert client.get(f"{ADMIN}/orders", params={"q": pending_order.order_number}).json()["total"] == 1


# ---------- customers ----------


def test_deactivating_a_customer_blocks_sign_in(client, as_admin, make_account, login):
    customer = make_account(RoleName.CUSTOMER)
    body = client.patch(f"{ADMIN}/customers/{customer.id}", json={"isActive": False}).json()
    assert body["isActive"] is False and body["role"] == "customer"
    assert login(customer.email).status_code == 401


def test_admin_cannot_deactivate_themselves(client, as_admin):
    response = client.patch(f"{ADMIN}/customers/{as_admin.id}", json={"isActive": False})
    assert response.status_code == 409 and response.json()["code"] == "cannot_deactivate_self"


def test_customer_list_includes_sales_totals(client, as_admin, make_account, make_order, db):
    customer = make_account(RoleName.CUSTOMER)
    order = make_order([("soundbeats-speakers", 1)], status=OrderStatus.DELIVERED)
    order.user_id, order.grand_total = customer.id, Decimal("12749.00")
    db.flush()
    row = client.get(f"{ADMIN}/customers", params={"q": customer.email}).json()["items"][0]
    assert row["orderCount"] == 1 and row["totalSpent"] == 12749.0
    assert client.get(f"{ADMIN}/customers", params={"role": "admin"}).json()["items"][0]["email"] == as_admin.email


# ---------- coupons ----------


def test_coupon_can_be_paused_and_limited(client, as_admin):
    coupon = client.get(f"{ADMIN}/coupons").json()[0]
    assert client.patch(f"{ADMIN}/coupons/{coupon['id']}", json={"isActive": False}).json()["isActive"] is False
    body = client.patch(f"{ADMIN}/coupons/{coupon['id']}", json={"usageLimit": 50, "description": ""}).json()
    assert body["usageLimit"] == 50 and body["description"] is None
    assert client.patch(f"{ADMIN}/coupons/{coupon['id']}", json={"usageLimit": None}).json()["usageLimit"] is None


# ---------- uploads ----------


@pytest.fixture
def media_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), "media_dir", str(tmp_path))
    return tmp_path


def image_bytes(fmt: str = "PNG", size=(64, 48)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, (200, 80, 40)).save(buffer, format=fmt)
    return buffer.getvalue()


def test_upload_stores_a_reencoded_webp(client, as_admin, media_dir):
    response = client.post(f"{ADMIN}/uploads", files={"file": ("photo.png", image_bytes(), "image/png")})
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["width"] == 64 and body["height"] == 48
    assert body["url"].startswith(get_settings().media_base_url + "/products/") and body["url"].endswith(".webp")
    stored = media_dir / "products" / body["url"].rsplit("/", 1)[1]
    with Image.open(stored) as saved:
        assert saved.format == "WEBP"


@pytest.mark.parametrize(
    ("payload", "code"),
    [
        (b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', "file_type_invalid"),
        (b"not an image at all", "file_type_invalid"),
        (b"", "file_empty"),
    ],
)
def test_upload_rejects_non_images(client, as_admin, media_dir, payload, code):
    response = client.post(f"{ADMIN}/uploads", files={"file": ("x.png", payload, "image/png")})
    assert response.status_code == 422 and response.json()["code"] == code
    assert not any(media_dir.rglob("*.webp"))


def test_upload_rejects_large_files(client, as_admin, media_dir, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_upload_bytes", 1024)
    response = client.post(f"{ADMIN}/uploads", files={"file": ("big.bmp", image_bytes("BMP", (200, 200)), "image/bmp")})
    assert response.status_code == 413 and response.json()["code"] == "file_too_large"


def test_media_files_are_served_as_cacheable_webp(tmp_path):
    (tmp_path / "photo.webp").write_bytes(b"RIFF....WEBP")
    site = Starlette(routes=[Mount("/media", MediaFiles(directory=tmp_path))])
    with TestClient(site) as media:
        found = media.get("/media/photo.webp")
        missing = media.get("/media/other.webp")
    assert found.status_code == 200 and found.headers["content-type"] == "image/webp"
    assert "immutable" in found.headers["cache-control"]
    assert missing.status_code == 404 and "cache-control" not in missing.headers
