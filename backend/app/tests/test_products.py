"""Catalogue listing: filters, facets, sorting, pagination, validation. Mirrors the frontend contract."""

from decimal import Decimal

import pytest

from app.models.enums import OrderStatus

URL = "/api/v1/products"


def names(resp) -> list[str]:
    return [p["name"] for p in resp.json()["items"]]


def test_default_listing_returns_all_active_products_with_facets(client):
    body = client.get(URL).json()
    assert body["total"] == 6 and body["page"] == 1 and body["pageSize"] == 12 and body["totalPages"] == 1
    assert {b["value"]: b["count"] for b in body["facets"]["brands"]} == {
        "ExampleBrand": 1,
        "FitTech": 1,
        "Samsung": 1,
        "SoundBeats": 2,
        "TechGadget": 1,
    }
    assert body["facets"]["priceRange"] == {"min": 12749.0, "max": 84999.0}
    assert body["facets"]["inStockCount"] == 6
    assert body["facets"]["onSaleCount"] == 0


def test_product_shape_matches_frontend_contract(client):
    p = client.get(URL, params={"q": "headphones"}).json()["items"][0]
    assert set(p) == {
        "id",
        "slug",
        "sku",
        "name",
        "brand",
        "category",
        "price",
        "compareAtPrice",
        "currency",
        "stock",
        "description",
        "highlights",
        "specifications",
        "images",
        "rating",
        "isFeatured",
        "createdAt",
    }
    assert p["price"] == 12749.0 and isinstance(p["price"], float)
    assert p["currency"] == "INR" and p["stock"] == 30 and p["rating"] is None
    assert p["createdAt"].endswith("Z")
    assert p["images"][0] == {
        "url": "/images/products/headphone.png",
        "alt": "Black wireless over-ear headphones",
        "width": 940,
        "height": 788,
    }


def test_featured_sort_lists_featured_first(client):
    assert names(client.get(URL))[:4] == [
        "14-inch Laptop, Core i5",
        "6.2-inch Smartphone, 128GB",
        "Wireless Over-Ear Headphones",
        "Smartwatch, 1.3-inch AMOLED",
    ]


@pytest.mark.parametrize(
    ("params", "expected"),
    [
        ({"category": "audio"}, {"Wireless Over-Ear Headphones", "Speakers"}),
        ({"brand": "SoundBeats"}, {"Wireless Over-Ear Headphones", "Speakers"}),
        ({"brand": ["SoundBeats", "FitTech"]}, {"Wireless Over-Ear Headphones", "Speakers", "Smartwatch, 1.3-inch AMOLED"}),
        ({"brand": "soundbeats"}, {"Wireless Over-Ear Headphones", "Speakers"}),
        ({"min_price": 15000, "max_price": 50000}, {"6.2-inch Smartphone, 128GB", "Smartwatch, 1.3-inch AMOLED", "Television"}),
        ({"min_price": 50000, "max_price": 15000}, {"6.2-inch Smartphone, 128GB", "Smartwatch, 1.3-inch AMOLED", "Television"}),
        ({"max_price": "12749.00"}, {"Wireless Over-Ear Headphones", "Speakers"}),
        (
            {"featured": "true"},
            {"14-inch Laptop, Core i5", "6.2-inch Smartphone, 128GB", "Wireless Over-Ear Headphones", "Smartwatch, 1.3-inch AMOLED"},
        ),
        ({"category": "audio", "brand": "FitTech"}, set()),
        ({"category": "audio", "brand": "SoundBeats", "max_price": 13000, "in_stock": 1}, {"Wireless Over-Ear Headphones", "Speakers"}),
        ({"q": "watch"}, {"Smartwatch, 1.3-inch AMOLED"}),
        ({"q": "WIRELESS sound"}, {"Wireless Over-Ear Headphones"}),
        ({"q": "amoled", "category": "audio"}, set()),
        ({"slug": ["samsung-television", "soundbeats-speakers"]}, {"Television", "Speakers"}),
    ],
)
def test_filters_alone_and_combined(client, params, expected):
    resp = client.get(URL, params=params)
    assert resp.status_code == 200
    assert set(names(resp)) == expected
    assert resp.json()["total"] == len(expected)


def test_search_treats_wildcards_literally(client):
    assert client.get(URL, params={"q": "%"}).json()["total"] == 0
    assert client.get(URL, params={"q": "_"}).json()["total"] == 0


def test_facets_ignore_brand_price_and_stock_filters(client):
    facets = client.get(URL, params={"category": "audio", "brand": "SoundBeats", "max_price": 1}).json()["facets"]
    assert facets["brands"] == [{"value": "SoundBeats", "label": "SoundBeats", "count": 2}]
    assert facets["priceRange"] == {"min": 12749.0, "max": 12749.0}


def test_in_stock_excludes_fully_reserved_products(client, db, product):
    tv = product("samsung-television")
    tv.inventory.reserved = tv.inventory.quantity
    db.flush()
    body = client.get(URL, params={"in_stock": 1}).json()
    assert "Television" not in names_from(body) and body["total"] == 5
    assert body["facets"]["inStockCount"] == 5
    assert client.get(f"{URL}/samsung-television").json()["stock"] == 0


def test_on_sale_returns_only_marked_down_products(client, db, product):
    product("soundbeats-speakers").compare_at_price = Decimal("14999.00")
    db.flush()
    body = client.get(URL, params={"on_sale": 1}).json()
    assert names_from(body) == ["Speakers"] and body["total"] == 1
    assert body["facets"]["onSaleCount"] == 1
    # The facet counts the scope, ignoring the on_sale filter itself.
    assert client.get(URL, params={"category": "tv-video"}).json()["facets"]["onSaleCount"] == 0


def names_from(body) -> list[str]:
    return [p["name"] for p in body["items"]]


def test_inactive_products_and_categories_are_hidden(client, db, product):
    product("soundbeats-speakers").is_active = False
    product("samsung-television").category.is_active = False
    db.flush()
    listed = names(client.get(URL))
    assert "Speakers" not in listed and "Television" not in listed
    assert client.get(f"{URL}/soundbeats-speakers").status_code == 404


@pytest.mark.parametrize(
    ("sort", "key", "reverse"),
    [("price_asc", "price", False), ("price_desc", "price", True), ("name_asc", "name", False)],
)
def test_sorting(client, sort, key, reverse):
    items = client.get(URL, params={"sort": sort}).json()["items"]
    values = [i[key] for i in items]
    assert values == sorted(values, reverse=reverse) if key == "price" else [v.lower() for v in values] == sorted(v.lower() for v in values)


def test_sort_newest_breaks_ties_by_newest_id(client):
    items = client.get(URL, params={"sort": "newest"}).json()["items"]
    assert items[0]["name"] == "Television"


def test_best_selling_counts_only_completed_sales(client, make_order):
    assert client.get(URL, params={"sort": "best_selling"}).json()["total"] == 0
    make_order([("fittech-smartwatch-1-3-inch-amoled", 3), ("soundbeats-speakers", 1)], OrderStatus.PAID)
    make_order([("soundbeats-speakers", 1)], OrderStatus.DELIVERED)
    make_order([("examplebrand-14-inch-laptop-core-i5", 50)], OrderStatus.PENDING_PAYMENT)  # not a sale
    make_order([("examplebrand-14-inch-laptop-core-i5", 50)], OrderStatus.CANCELLED)  # not a sale
    body = client.get(URL, params={"sort": "best_selling"}).json()
    assert names_from(body) == ["Smartwatch, 1.3-inch AMOLED", "Speakers"]


def test_pagination(client):
    first = client.get(URL, params={"page_size": 4}).json()
    second = client.get(URL, params={"page_size": 4, "page": 2}).json()
    assert len(first["items"]) == 4 and len(second["items"]) == 2 and first["totalPages"] == 2
    assert not {p["id"] for p in first["items"]} & {p["id"] for p in second["items"]}
    past_end = client.get(URL, params={"page_size": 4, "page": 9}).json()
    assert past_end["items"] == [] and past_end["total"] == 6


@pytest.mark.parametrize(
    "params",
    [
        {"sort": "bogus"},
        {"page": 0},
        {"page_size": 49},
        {"min_price": -1},
        {"min_price": "abc"},
        {"max_price": "1.234"},
        {"q": "x" * 101},
    ],
)
def test_invalid_parameters_return_422_with_error_shape(client, params):
    resp = client.get(URL, params=params)
    assert resp.status_code == 422
    body = resp.json()
    assert body["code"] == "validation_error" and body["errors"]


def test_rating_uses_only_approved_reviews(client, make_review):
    from app.models.enums import ReviewStatus

    make_review("fittech-smartwatch-1-3-inch-amoled", 5)
    make_review("fittech-smartwatch-1-3-inch-amoled", 4)
    make_review("fittech-smartwatch-1-3-inch-amoled", 1, status=ReviewStatus.PENDING)
    p = client.get(f"{URL}/fittech-smartwatch-1-3-inch-amoled").json()
    assert p["rating"] == {"average": 4.5, "count": 2}


def test_money_is_exact(product):
    assert product("examplebrand-14-inch-laptop-core-i5").price == Decimal("84999.00")
