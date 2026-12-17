"""Idempotent development seed: roles + the catalogue. Run with `python -m app.db.seed`.

Re-running updates existing rows (matched by slug/SKU) instead of duplicating them.
Refuses to run in production.
"""

import json
import logging
import re
from decimal import Decimal
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.logging import configure_logging
from app.models import Brand, Category, Inventory, Product, ProductImage, ProductSpecification, Role
from app.models.enums import RoleName

logger = logging.getLogger(__name__)
SEED_FILE = Path(__file__).parent / "seed_data" / "catalog.json"


def slugify(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def seed_roles(session: Session) -> None:
    for name in RoleName:
        if not session.scalar(select(Role).where(Role.name == name.value)):
            session.add(Role(name=name.value, description=f"{name.value.title()} role"))


def seed_catalog(session: Session, data: dict) -> None:
    categories: dict[str, Category] = {}
    for item in data["categories"]:
        category = session.scalar(select(Category).where(Category.slug == item["slug"])) or Category(slug=item["slug"])
        category.name = item["name"]
        category.description = item["description"]
        category.image_url = item["image"]["url"]
        category.image_alt = item["image"]["alt"]
        category.image_width = item["image"]["width"]
        category.image_height = item["image"]["height"]
        category.position = item["position"]
        category.is_active = True
        session.add(category)
        categories[item["slug"]] = category

    brands: dict[str, Brand] = {}
    for name in sorted({p["brand"] for p in data["products"]}):
        brand = session.scalar(select(Brand).where(Brand.name == name)) or Brand(name=name, slug=slugify(name))
        session.add(brand)
        brands[name] = brand
    session.flush()

    for item in data["products"]:
        product = session.scalar(select(Product).where(Product.sku == item["sku"])) or Product(sku=item["sku"])
        product.slug = item["slug"]
        product.name = item["name"]
        product.description = item["description"]
        product.highlights = item["highlights"]
        product.category = categories[item["category"]]
        product.brand = brands[item["brand"]]
        product.price = Decimal(item["price"])
        product.compare_at_price = Decimal(item["compare_at_price"]) if item.get("compare_at_price") else None
        product.is_featured = item["featured"]
        product.is_active = True
        product.images = [
            ProductImage(url=i["url"], alt_text=i["alt"], width=i["width"], height=i["height"], position=n)
            for n, i in enumerate(item["images"])
        ]
        product.specifications = [
            ProductSpecification(label=label, value=value, position=n) for n, (label, value) in enumerate(item["specifications"])
        ]
        if product.inventory is None:
            product.inventory = Inventory(quantity=item["stock"], reserved=0)
        else:
            product.inventory.quantity = max(item["stock"], product.inventory.reserved)
        session.add(product)


def run(session: Session) -> None:
    data = json.loads(SEED_FILE.read_text(encoding="utf-8"))
    seed_roles(session)
    seed_catalog(session, data)
    session.commit()


if __name__ == "__main__":
    settings = get_settings()
    configure_logging(settings.log_level)
    if settings.is_production:
        raise SystemExit("Refusing to seed development data in production.")
    from app.db.session import SessionLocal

    with SessionLocal() as db:
        run(db)
        logger.info("Seed complete: %d products", db.query(Product).count())
