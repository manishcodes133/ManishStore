from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import DbSession
from app.schemas.catalog import SearchSuggestionsOut
from app.services.catalog_service import CatalogService

router = APIRouter(prefix="/search", tags=["Catalogue"])


@router.get("/suggestions", response_model=SearchSuggestionsOut, summary="Products and brands matching by name or brand")
def suggestions(
    db: DbSession,
    q: Annotated[str, Query(min_length=1, max_length=100)],
    limit: Annotated[int, Query(ge=1, le=10)] = 6,
) -> SearchSuggestionsOut:
    return CatalogService(db).suggestions(q, limit)
