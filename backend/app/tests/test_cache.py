"""Redis: the catalogue read cache (hits, misses, invalidation, fail-open), and rate limits on sign-in."""

from unittest.mock import patch

from app.integrations import cache, redis_client
from app.models.enums import RoleName
from app.services.catalog_service import CatalogService
from app.tests.conftest import API, PASSWORD

ADMIN = f"{API}/admin"
LAPTOP = "examplebrand-14-inch-laptop-core-i5"  # from the frozen test catalogue


def test_repeat_catalogue_reads_are_served_from_the_cache(client, product):
    product(LAPTOP)
    with patch.object(CatalogService, "list_products", autospec=True, side_effect=CatalogService.list_products) as load:
        first = client.get(f"{API}/products?q=laptop")
        second = client.get(f"{API}/products?q=laptop")
        assert first.status_code == second.status_code == 200
        assert second.json() == first.json()
        assert load.call_count == 1  # the second request never reached the database

        client.get(f"{API}/products?q=headphones")  # a different query is a different cache entry
        assert load.call_count == 2


def test_cached_product_pages_keep_their_types(client, product):
    p = product(LAPTOP)
    first = client.get(f"{API}/products/{p.slug}").json()
    second = client.get(f"{API}/products/{p.slug}").json()  # from the cache
    assert second == first
    assert isinstance(second["price"], float)


def test_catalogue_version_bump_makes_old_entries_unreachable(client):
    with patch.object(CatalogService, "list_categories", autospec=True, side_effect=CatalogService.list_categories) as load:
        client.get(f"{API}/categories")
        client.get(f"{API}/categories")
        assert load.call_count == 1

        cache.invalidate_catalog()
        client.get(f"{API}/categories")
        assert load.call_count == 2


def test_admin_product_edit_invalidates_the_storefront(client, product, make_account, login):
    p = product(LAPTOP)
    before = client.get(f"{API}/products/{p.slug}").json()["isFeatured"]  # now cached
    admin = make_account(RoleName.ADMIN)
    assert login(admin.email, PASSWORD).status_code == 200

    response = client.patch(f"{ADMIN}/products/{p.id}", json={"isFeatured": not before})
    assert response.status_code == 200, response.text
    assert client.get(f"{API}/products/{p.slug}").json()["isFeatured"] is (not before)


def test_storefront_still_works_when_redis_is_down(client, product, monkeypatch):
    product(LAPTOP)

    def broken():
        raise ConnectionError("redis is down")

    monkeypatch.setattr(redis_client, "get_redis", broken)
    assert client.get(f"{API}/products?q=laptop").status_code == 200
    assert client.get(f"{API}/categories").status_code == 200


def test_login_is_rate_limited_per_address(client, make_account, csrf, login):
    account = make_account()
    for _ in range(10):
        assert login(account.email, "wrong password here").status_code == 401
    blocked = login(account.email, "wrong password here")
    assert blocked.status_code == 429
    assert blocked.json()["code"] == "rate_limited"


def test_rate_limits_fail_open_when_redis_is_down(client, make_account, csrf, login, monkeypatch):
    def broken():
        raise ConnectionError("redis is down")

    monkeypatch.setattr(redis_client, "get_redis", broken)
    account = make_account()
    for _ in range(12):
        assert login(account.email, "wrong password here").status_code == 401  # never 429 while Redis is down
