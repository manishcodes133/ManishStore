from fastapi import APIRouter

from app.api.v1.endpoints import admin, auth, cart, categories, checkout, engagement, health, products, search

api_router = APIRouter()
for module in (health, products, categories, search, engagement, auth, cart, checkout, admin):
    api_router.include_router(module.router)
