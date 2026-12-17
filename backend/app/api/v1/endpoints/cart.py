from typing import Annotated

from fastapi import APIRouter, Path, Response

from app.api.cookies import set_cart_cookie
from app.api.deps import CsrfProtected, DbSession, Owner
from app.schemas.commerce import CartItemIn, CartOut, CartQuantityIn
from app.schemas.common import ErrorResponse
from app.services.cart_service import CartService

router = APIRouter(prefix="/cart", tags=["Cart"], dependencies=[CsrfProtected])

ProductId = Annotated[int, Path(ge=1)]


@router.get("", response_model=CartOut, summary="The cart of the signed-in user or guest, priced from current data")
def get_cart(owner: Owner, db: DbSession) -> CartOut:
    service = CartService(db)
    return service.view(service.find(owner))


@router.post(
    "/items",
    response_model=CartOut,
    responses={404: {"model": ErrorResponse}, 409: {"model": ErrorResponse}},
    summary="Add units of a product (capped at stock and the per-line limit)",
)
def add_item(payload: CartItemIn, owner: Owner, response: Response, db: DbSession) -> CartOut:
    cart, new_guest_token = CartService(db).add(owner, payload.product_id, payload.quantity)
    if new_guest_token:
        set_cart_cookie(response, new_guest_token)
    return cart


@router.put(
    "/items/{product_id}",
    response_model=CartOut,
    responses={404: {"model": ErrorResponse}, 409: {"model": ErrorResponse}},
    summary="Set a line's quantity (capped at stock and the per-line limit)",
)
def set_quantity(product_id: ProductId, payload: CartQuantityIn, owner: Owner, db: DbSession) -> CartOut:
    return CartService(db).set_quantity(owner, product_id, payload.quantity)


@router.delete("/items/{product_id}", response_model=CartOut, summary="Remove a line")
def remove_item(product_id: ProductId, owner: Owner, db: DbSession) -> CartOut:
    return CartService(db).remove(owner, product_id)


@router.delete("", response_model=CartOut, summary="Empty the cart")
def clear_cart(owner: Owner, db: DbSession) -> CartOut:
    return CartService(db).clear(owner)
