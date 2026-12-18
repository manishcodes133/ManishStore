"""Sanity checks on the development catalogue (seed_data/catalog.json), which tests do not otherwise load."""

import json
from decimal import Decimal
from pathlib import Path

from app.db.seed import SEED_FILE

FRONTEND_PUBLIC = Path(__file__).resolve().parents[3] / "frontend" / "public"
DATA = json.loads(SEED_FILE.read_text(encoding="utf-8"))


def test_slugs_and_skus_are_unique():
    products = DATA["products"]
    assert len({p["slug"] for p in products}) == len(products)
    assert len({p["sku"] for p in products}) == len(products)
    assert len({c["slug"] for c in DATA["categories"]}) == len(DATA["categories"])


def test_products_reference_known_categories_and_sane_prices():
    categories = {c["slug"] for c in DATA["categories"]}
    for p in DATA["products"]:
        assert p["category"] in categories, p["slug"]
        assert Decimal(p["price"]) > 0 and p["stock"] >= 0, p["slug"]
        if "compare_at_price" in p:
            assert Decimal(p["compare_at_price"]) > Decimal(p["price"]), p["slug"]


def test_every_image_exists_in_the_frontend():
    if not FRONTEND_PUBLIC.exists():  # backend-only checkout, e.g. inside the Docker image
        return
    urls = [c["image"]["url"] for c in DATA["categories"]]
    urls += [img["url"] for p in DATA["products"] for img in p["images"]]
    missing = [u for u in urls if not (FRONTEND_PUBLIC / u.lstrip("/")).is_file()]
    assert missing == []
