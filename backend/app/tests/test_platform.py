"""Health, error format, headers, OpenAPI, and pure service helpers."""

from decimal import Decimal

from app.services.catalog_service import ListQuery, search_terms


def test_health(client):
    assert client.get("/api/v1/health/live").json() == {"status": "ok"}
    ready = client.get("/api/v1/health/ready")
    assert ready.status_code == 200 and ready.json()["database"] == "ok"


def test_unknown_route_uses_error_shape(client):
    resp = client.get("/api/v1/nope")
    assert resp.status_code == 404 and resp.json() == {"detail": "Not Found", "code": "not_found"}


def test_security_and_request_id_headers(client):
    resp = client.get("/api/v1/health/live", headers={"X-Request-ID": "trace-12345678"})
    assert resp.headers["X-Request-ID"] == "trace-12345678"
    assert resp.headers["X-Content-Type-Options"] == "nosniff" and resp.headers["X-Frame-Options"] == "DENY"
    # Unsafe incoming ids are replaced, never echoed.
    assert client.get("/api/v1/health/live", headers={"X-Request-ID": "<script>"}).headers["X-Request-ID"] != "<script>"


def test_cors_allows_only_configured_origin(client):
    ok = client.options("/api/v1/products", headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "GET"})
    bad = client.options("/api/v1/products", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"})
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:3000"
    assert "access-control-allow-origin" not in bad.headers


def test_openapi_documents_all_endpoints(client):
    paths = client.get("/api/v1/openapi.json").json()["paths"]
    assert {
        "/api/v1/products",
        "/api/v1/products/{slug}",
        "/api/v1/products/{slug}/related",
        "/api/v1/categories",
        "/api/v1/search/suggestions",
        "/api/v1/newsletter/subscriptions",
        "/api/v1/reviews/featured",
    } <= set(paths)


def test_search_terms():
    assert search_terms("  Wireless   SOUND ") == ("wireless", "sound")
    assert search_terms(None) == ()
    assert len(search_terms(" ".join(f"t{i}" for i in range(20)))) == 8


def test_list_query_normalises_filters():
    f = ListQuery(min_price=Decimal("500"), max_price=Decimal("100"), brands=("A", " A ", "", "B"), slugs=("x", "x")).filters()
    assert (f.min_price, f.max_price) == (Decimal("100"), Decimal("500"))
    assert f.brands == ("A", "B") and f.slugs == ("x",)
