"""Server-side carts. A cart belongs to a signed-in user, or to a guest identified by an opaque cookie token.

Prices are never stored in the cart: every view re-reads the product, so the cart always shows
the current price and stock.
"""

from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ConflictError, NotFoundError
from app.core.security import new_token
from app.models import Cart, CartItem, Product
from app.models.types import ZERO
from app.repositories.commerce_repository import CartRepository
from app.schemas.commerce import CartLineOut, CartOut


@dataclass(frozen=True)
class CartOwner:
    user_id: int | None = None
    guest_token: str | None = None


def line_limit(product: Product | None, per_line_cap: int) -> int:
    """Most units one cart line may hold: available stock, capped per line. 0 when the product can't be bought."""
    if product is None or not product.is_active or product.inventory is None:
        return 0
    return max(0, min(product.inventory.available, per_line_cap))


class CartService:
    def __init__(self, session: Session):
        self.session = session
        self.carts = CartRepository(session)
        self.cap = get_settings().max_quantity_per_line

    # ---------- lookup ----------

    def find(self, owner: CartOwner) -> Cart | None:
        if owner.user_id is not None:
            return self.carts.get_for_user(owner.user_id)
        if owner.guest_token:
            return self.carts.get_for_guest(owner.guest_token)
        return None

    def get_or_create(self, owner: CartOwner) -> tuple[Cart, str | None]:
        """Returns the cart and, when a guest cart was just created, its new token (to set as a cookie)."""
        cart = self.find(owner)
        if cart is not None:
            return cart, None
        if owner.user_id is not None:
            try:
                with self.session.begin_nested():
                    return self.carts.add(Cart(user_id=owner.user_id)), None
            except IntegrityError:  # created by a concurrent request
                return self.carts.get_for_user(owner.user_id), None
        token = new_token()
        return self.carts.add(Cart(guest_token=token)), token

    # ---------- views ----------

    def view(self, cart: Cart | None) -> CartOut:
        lines: list[CartLineOut] = []
        subtotal = ZERO
        count = 0
        for item in sorted(cart.items, key=lambda i: i.id) if cart else []:
            product = item.product
            limit = line_limit(product, self.cap)
            line_total = Decimal(product.price) * item.quantity
            subtotal += line_total
            count += item.quantity
            lines.append(
                CartLineOut(
                    product_id=product.id,
                    slug=product.slug,
                    name=product.name,
                    brand=product.brand.name,
                    image=product.images[0].url if product.images else None,
                    unit_price=product.price,
                    compare_at_price=product.compare_at_price,
                    quantity=item.quantity,
                    line_total=line_total,
                    max_quantity=limit,
                    has_issue=item.quantity > limit,
                )
            )
        return CartOut(items=lines, item_count=count, subtotal=subtotal, max_quantity_per_line=self.cap)

    # ---------- changes ----------

    def _purchasable(self, product_id: int) -> tuple[Product, int]:
        product = self.carts.product(product_id)
        if product is None or not product.is_active:
            raise NotFoundError("This product is no longer available.", code="product_not_found")
        return product, line_limit(product, self.cap)

    def add(self, owner: CartOwner, product_id: int, quantity: int) -> tuple[CartOut, str | None]:
        product, limit = self._purchasable(product_id)
        if limit == 0:
            raise ConflictError(f"{product.name} is out of stock.", code="out_of_stock")
        cart, new_guest_token = self.get_or_create(owner)
        item = next((i for i in cart.items if i.product_id == product_id), None)
        if item is None:
            cart.items.append(CartItem(product_id=product_id, product=product, quantity=min(quantity, limit)))
        else:
            # Never lower a quantity here; an "add" that would exceed the limit tops the line up to it.
            item.quantity = max(item.quantity, min(item.quantity + quantity, limit))
        self.session.flush()
        return self.view(cart), new_guest_token

    def set_quantity(self, owner: CartOwner, product_id: int, quantity: int) -> CartOut:
        cart = self.find(owner)
        item = next((i for i in cart.items if i.product_id == product_id), None) if cart else None
        if item is None:
            raise NotFoundError("That item isn't in your cart.", code="not_in_cart")
        product, limit = self._purchasable(product_id)
        if limit == 0:
            raise ConflictError(f"{product.name} is out of stock. Remove it to continue.", code="out_of_stock")
        item.quantity = min(quantity, limit)
        self.session.flush()
        return self.view(cart)

    def remove(self, owner: CartOwner, product_id: int) -> CartOut:
        cart = self.find(owner)
        if cart is not None:
            cart.items[:] = [i for i in cart.items if i.product_id != product_id]
            self.session.flush()
        return self.view(cart)

    def clear(self, owner: CartOwner) -> CartOut:
        cart = self.find(owner)
        if cart is not None:
            cart.items.clear()
            self.session.flush()
        return self.view(cart)

    def merge_guest_cart(self, guest_token: str, user_id: int) -> None:
        """At sign-in, moves the guest cart's lines into the user's cart (adding quantities, within the per-line cap)."""
        guest = self.carts.get_for_guest(guest_token)
        if guest is None:
            return
        if guest.items:
            cart, _ = self.get_or_create(CartOwner(user_id=user_id))
            existing = {i.product_id: i for i in cart.items}
            for line in guest.items:
                if line.product_id in existing:
                    item = existing[line.product_id]
                    item.quantity = min(item.quantity + line.quantity, self.cap)
                else:
                    cart.items.append(CartItem(product_id=line.product_id, product=line.product, quantity=min(line.quantity, self.cap)))
        self.carts.delete(guest)
