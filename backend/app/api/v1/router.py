from fastapi import APIRouter

from app.api.v1.endpoints import categories, engagement, health, products, search

api_router = APIRouter()
for module in (health, products, categories, search, engagement):
    api_router.include_router(module.router)
