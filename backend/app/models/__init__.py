"""Import every model so Base.metadata is complete (Alembic autogenerate and tests rely on this)."""

from app.models.auth import AuthSession
from app.models.catalog import Brand, Category, Inventory, Product, ProductImage, ProductSpecification
from app.models.commerce import (
    Cart,
    CartItem,
    Coupon,
    NewsletterSubscriber,
    Order,
    OrderItem,
    Payment,
    PaymentEvent,
    Review,
    Wishlist,
)
from app.models.user import Address, Role, User

__all__ = [
    "Address",
    "AuthSession",
    "Brand",
    "Cart",
    "CartItem",
    "Category",
    "Coupon",
    "Inventory",
    "NewsletterSubscriber",
    "Order",
    "OrderItem",
    "Payment",
    "PaymentEvent",
    "Product",
    "ProductImage",
    "ProductSpecification",
    "Review",
    "Role",
    "User",
    "Wishlist",
]
