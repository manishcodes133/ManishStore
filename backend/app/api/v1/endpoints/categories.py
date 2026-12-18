from fastapi import APIRouter

from app.api.deps import DbSession
from app.integrations.cache import read_through
from app.schemas.catalog import CategoryOut
from app.schemas.common import ApiModel
from app.services.catalog_service import CatalogService

router = APIRouter(prefix="/categories", tags=["Catalogue"])


class CategoryList(ApiModel):
    """Cache wrapper: the cache stores one JSON object per entry."""

    items: list[CategoryOut]


@router.get("", response_model=list[CategoryOut], summary="Active categories with product count and starting price")
def list_categories(db: DbSession) -> list[CategoryOut]:
    return read_through(CategoryList, "categories", "all", lambda: CategoryList(items=CatalogService(db).list_categories())).items
