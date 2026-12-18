from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models import Cart, CartItem, Coupon, Inventory, Order, Product
from app.models.enums import OrderStatus

# Orders that still hold a coupon use (cancelled and failed ones give it back).
COUPON_HOLDING_STATUSES = tuple(s for s in OrderStatus if s not in (OrderStatus.CANCELLED, OrderStatus.PAYMENT_FAILED))


class CartRepository:
    def __init__(self, session: Session):
        self.session = session

    def _query(self):
        # Products, their stock and images are needed to price and display every line.
        return select(Cart).options(selectinload(Cart.items).joinedload(CartItem.product))

    def get_for_user(self, user_id: int) -> Cart | None:
        return self.session.scalar(self._query().where(Cart.user_id == user_id))

    def get_for_guest(self, token: str) -> Cart | None:
        return self.session.scalar(self._query().where(Cart.guest_token == token, Cart.user_id.is_(None)))

    def lock_for_user(self, user_id: int) -> Cart | None:
        stmt = select(Cart).where(Cart.user_id == user_id).with_for_update().execution_options(populate_existing=True)
        return self.session.scalar(stmt)

    def lock_items(self, cart_id: int) -> list[CartItem]:
        """Locks the cart's lines and reads their products as last committed (for checkout)."""
        stmt = (
            select(CartItem)
            .options(joinedload(CartItem.product))
            .where(CartItem.cart_id == cart_id)
            .order_by(CartItem.id)
            .with_for_update(of=CartItem)
            .execution_options(populate_existing=True)
        )
        return list(self.session.scalars(stmt).unique())

    def add(self, cart: Cart) -> Cart:
        self.session.add(cart)
        self.session.flush()
        return cart

    def delete(self, cart: Cart) -> None:
        self.session.delete(cart)
        self.session.flush()

    def product(self, product_id: int) -> Product | None:
        return self.session.get(Product, product_id)


class OrderRepository:
    def __init__(self, session: Session):
        self.session = session

    def _query(self):
        return select(Order).options(selectinload(Order.items))

    def get_by_idempotency_key(self, key: str) -> Order | None:
        # Deliberately not a locking read: SELECT ... FOR UPDATE on a key that doesn't exist yet takes a gap
        # lock in InnoDB, and concurrent checkouts inserting orders then deadlock on it. The unique index on
        # idempotency_key is what guarantees one order per key.
        return self.session.scalar(self._query().where(Order.idempotency_key == key).execution_options(populate_existing=True))

    def get_for_user(self, order_number: str, user_id: int, *, for_update: bool = False) -> Order | None:
        stmt = self._query().where(Order.order_number == order_number, Order.user_id == user_id)
        if for_update:
            stmt = stmt.with_for_update().execution_options(populate_existing=True)
        return self.session.scalar(stmt)

    def list_for_user(self, user_id: int, limit: int = 50) -> list[Order]:
        stmt = self._query().where(Order.user_id == user_id).order_by(Order.created_at.desc(), Order.id.desc()).limit(limit)
        return list(self.session.scalars(stmt))

    def number_exists(self, order_number: str) -> bool:
        return self.session.scalar(select(func.count()).select_from(Order).where(Order.order_number == order_number)) > 0

    def add(self, order: Order) -> Order:
        self.session.add(order)
        self.session.flush()
        return order

    def lock_inventory(self, product_ids: list[int]) -> dict[int, Inventory]:
        """Locks stock rows in id order (a fixed order means concurrent checkouts can't deadlock)."""
        stmt = (
            select(Inventory)
            .where(Inventory.product_id.in_(product_ids))
            .order_by(Inventory.product_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        return {row.product_id: row for row in self.session.scalars(stmt)}

    def reserve_stock(self, product_id: int, quantity: int) -> bool:
        """Atomically holds units for an order. False (and no change) if fewer than `quantity` are available."""
        result = self.session.execute(
            update(Inventory)
            .where(Inventory.product_id == product_id, Inventory.quantity - Inventory.reserved >= quantity)
            .values(reserved=Inventory.reserved + quantity)
            .execution_options(synchronize_session="fetch")
        )
        return result.rowcount == 1

    def consume_reserved(self, product_id: int, quantity: int) -> bool:
        """Turns held units into sold ones (payment received): both on-hand and held counts drop."""
        result = self.session.execute(
            update(Inventory)
            .where(Inventory.product_id == product_id, Inventory.reserved >= quantity, Inventory.quantity >= quantity)
            .values(quantity=Inventory.quantity - quantity, reserved=Inventory.reserved - quantity)
            .execution_options(synchronize_session="fetch")
        )
        return result.rowcount == 1

    def restock(self, product_id: int, quantity: int) -> None:
        """Puts sold units back on hand (an order refunded before it shipped)."""
        self.session.execute(
            update(Inventory)
            .where(Inventory.product_id == product_id)
            .values(quantity=Inventory.quantity + quantity)
            .execution_options(synchronize_session="fetch")
        )

    def get_by_number(self, order_number: str, *, for_update: bool = False) -> Order | None:
        stmt = self._query().where(Order.order_number == order_number)
        if for_update:
            stmt = stmt.with_for_update().execution_options(populate_existing=True)
        return self.session.scalar(stmt)

    def release_stock(self, product_id: int, quantity: int) -> None:
        self.session.execute(
            update(Inventory)
            .where(Inventory.product_id == product_id)
            .values(reserved=func.greatest(Inventory.reserved - quantity, 0))
            .execution_options(synchronize_session="fetch")
        )


class CouponRepository:
    def __init__(self, session: Session):
        self.session = session

    def get_by_code(self, code: str) -> Coupon | None:
        return self.session.scalar(select(Coupon).where(Coupon.code == code))

    def get(self, coupon_id: int, *, for_update: bool = False) -> Coupon | None:
        stmt = select(Coupon).where(Coupon.id == coupon_id)
        if for_update:
            stmt = stmt.with_for_update().execution_options(populate_existing=True)
        return self.session.scalar(stmt)

    def claim_use(self, coupon_id: int) -> bool:
        """Atomically counts one use. False if the coupon's overall limit is already reached."""
        result = self.session.execute(
            update(Coupon)
            .where(Coupon.id == coupon_id, (Coupon.usage_limit.is_(None)) | (Coupon.used_count < Coupon.usage_limit))
            .values(used_count=Coupon.used_count + 1)
            .execution_options(synchronize_session="fetch")
        )
        return result.rowcount == 1

    def release_use(self, coupon_id: int) -> None:
        self.session.execute(
            update(Coupon)
            .where(Coupon.id == coupon_id)
            .values(used_count=func.greatest(Coupon.used_count - 1, 0))
            .execution_options(synchronize_session="fetch")
        )

    def uses_by_user(self, coupon_id: int, user_id: int) -> int:
        stmt = (
            select(func.count())
            .select_from(Order)
            .where(Order.coupon_id == coupon_id, Order.user_id == user_id, Order.status.in_(COUPON_HOLDING_STATUSES))
        )
        return int(self.session.scalar(stmt) or 0)

    def list(self) -> list[Coupon]:
        return list(self.session.scalars(select(Coupon).order_by(Coupon.created_at.desc(), Coupon.id.desc())))

    def add(self, coupon: Coupon) -> Coupon:
        self.session.add(coupon)
        self.session.flush()
        return coupon
