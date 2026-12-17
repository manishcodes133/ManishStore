"""Product detail, related products, suggestions and categories."""


def test_product_detail(client):
    resp = client.get("/api/v1/products/examplebrand-14-inch-laptop-core-i5")
    assert resp.status_code == 200
    body = resp.json()
    assert body["sku"] == "MS-CMP-0001" and body["brand"] == "ExampleBrand"
    assert body["category"] == {"slug": "computers", "name": "Laptops"}
    assert [s["label"] for s in body["specifications"]] == ["Processor", "Memory", "Storage", "Display"]


def test_unknown_product_returns_404_error_shape(client):
    resp = client.get("/api/v1/products/does-not-exist")
    assert resp.status_code == 404
    assert resp.json() == {"detail": "Product not found.", "code": "product_not_found"}


def test_invalid_slug_is_rejected(client):
    assert client.get("/api/v1/products/Bad_Slug!").status_code == 422


def test_related_prefers_same_category_then_brand(client):
    related = client.get("/api/v1/products/soundbeats-wireless-over-ear-headphones/related").json()
    assert [p["name"] for p in related] == ["Speakers"]
    assert client.get("/api/v1/products/samsung-television/related").json() == []
    assert client.get("/api/v1/products/nope/related").status_code == 404


def test_suggestions_match_name_or_brand_only(client):
    body = client.get("/api/v1/search/suggestions", params={"q": "sound"}).json()
    assert body["brands"] == [{"value": "SoundBeats", "label": "SoundBeats", "count": 2}]
    assert [p["name"] for p in body["products"]] == ["Wireless Over-Ear Headphones", "Speakers"]
    assert set(body["products"][0]) == {"id", "slug", "name", "brand", "price", "images", "category"}
    # "quad-core" appears only in a description, so it must not be suggested.
    assert client.get("/api/v1/search/suggestions", params={"q": "quad-core"}).json()["products"] == []


def test_suggestions_limit_and_validation(client):
    assert len(client.get("/api/v1/search/suggestions", params={"q": "e", "limit": 2}).json()["products"]) == 2
    assert client.get("/api/v1/search/suggestions").status_code == 422
    assert client.get("/api/v1/search/suggestions", params={"q": "a", "limit": 11}).status_code == 422


def test_categories_include_counts_and_starting_price(client):
    body = client.get("/api/v1/categories").json()
    assert [c["slug"] for c in body] == ["computers", "mobiles", "audio", "wearables", "tv-video"]
    audio = next(c for c in body if c["slug"] == "audio")
    assert audio["productCount"] == 2 and audio["startingPrice"] == 12749.0
    assert audio["image"]["url"] == "/images/products/headphone.png"


def test_category_without_active_products_reports_zero(client, db, product):
    product("samsung-television").is_active = False
    db.flush()
    tv = next(c for c in client.get("/api/v1/categories").json() if c["slug"] == "tv-video")
    assert tv["productCount"] == 0 and tv["startingPrice"] is None
