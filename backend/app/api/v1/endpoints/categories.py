from fastapi import APIRouter

from app.api.deps import DbSession
from app.schemas.catalog import CategoryOut
from app.services.catalog_service import CatalogService

router = APIRouter(prefix="/categories", tags=["Catalogue"])


@router.get("", response_model=list[CategoryOut], summary="Active categories with product count and starting price")
def list_categories(db: DbSession) -> list[CategoryOut]:
    return CatalogService(db).list_categories()
