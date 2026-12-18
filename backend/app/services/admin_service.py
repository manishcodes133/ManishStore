"""Admin dashboard: statistics, product, order, customer and coupon management.

Every method here is reachable only through routes that require the admin role.
"""

import math
from datetime import date, datetime, timedelta
from decimal import Decimal

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.clock import utcnow
from app.core.config import get_settings
from app.core.errors import ConflictError, NotFoundError, UnprocessableError
from app.db.seed import slugify
from app.models import Brand, Inventory, Order, Product, ProductImage, ProductSpecification, User
from app.models.enums import OrderStatus
from app.models.types import ZERO
from app.repositories.admin_repository import STORE_UTC_OFFSET, AdminRepository, ProductSortKey, ProductStatusFilter, StockFilter
from app.repositories.commerce_repository import CouponRepository, OrderRepository
from app.repositories.user_repository import AuthSessionRepository
from app.schemas.admin import (
    AdminCategoryOut,
    AdminCustomerOut,
    AdminCustomerPage,
    AdminImageIO,
    AdminOrderOut,
    AdminOrderPage,
    AdminOrderSummaryOut,
    AdminProductIn,
    AdminProductOut,
    AdminProductPage,
    AdminProductPatchIn,
    AdminProductSummaryOut,
    AdminSpecIO,
    BrandOut,
    CouponPatchIn,
    CustomerPatchIn,
    CustomerRefOut,
    DailyPointOut,
    DashboardOut,
    KpiOut,
    LowStockOut,
    RecentOrderOut,
    StatusCountOut,
    TopProductOut,
)
from app.schemas.catalog import CategorySummaryOut
from app.schemas.commerce import CouponOut
from app.services.checkout_service import _naive_utc, cancel_unpaid, money, to_order_out

STORE_TZ = timedelta(hours=5, minutes=30)  # matches STORE_UTC_OFFSET
DASHBOARD_RANGES = (7, 30, 90)

# Allowed manual status changes. Payment-provider statuses (payment_failed) are set by the payment flow, never here.
ORDER_TRANSITIONS: dict[OrderStatus, tuple[OrderStatus, ...]] = {
    OrderStatus.PENDING_PAYMENT: (OrderStatus.PAID, OrderStatus.CANCELLED),
    OrderStatus.PAID: (OrderStatus.PROCESSING, OrderStatus.REFUNDED),
    OrderStatus.PROCESSING: (OrderStatus.SHIPPED, OrderStatus.REFUNDED),
    OrderStatus.SHIPPED: (OrderStatus.DELIVERED,),
    OrderStatus.DELIVERED: (OrderStatus.REFUNDED,),
    OrderStatus.CANCELLED: (),
    OrderStatus.REFUNDED: (),
    OrderStatus.PAYMENT_FAILED: (),
}


def _page_count(total: int, page_size: int) -> int:
    return max(1, math.ceil(total / page_size))


def _product_summary(p: Product) -> AdminProductSummaryOut:
    inv = p.inventory
    return AdminProductSummaryOut(
        id=p.id,
        slug=p.slug,
        sku=p.sku,
        name=p.name,
        brand=p.brand.name,
        category=CategorySummaryOut(slug=p.category.slug, name=p.category.name),
        price=p.price,
        compare_at_price=p.compare_at_price,
        quantity=inv.quantity if inv else 0,
        reserved=inv.reserved if inv else 0,
        available=inv.available if inv else 0,
        is_active=p.is_active,
        is_featured=p.is_featured,
        image=p.images[0].url if p.images else None,
        updated_at=p.updated_at,
    )


def _product_out(p: Product) -> AdminProductOut:
    return AdminProductOut(
        **_product_summary(p).model_dump(),
        description=p.description,
        highlights=list(p.highlights or []),
        specifications=[AdminSpecIO(label=s.label, value=s.value) for s in p.specifications],
        images=[AdminImageIO(url=i.url, alt=i.alt_text, width=i.width, height=i.height) for i in p.images],
        created_at=p.created_at,
    )


class AdminService:
    def __init__(self, session: Session):
        self.session = session
        self.repo = AdminRepository(session)
        self.orders = OrderRepository(session)
        self.coupons = CouponRepository(session)

    # ---------- dashboard ----------

    def dashboard(self, days: int) -> DashboardOut:
        if days not in DASHBOARD_RANGES:
            raise UnprocessableError(f"Choose a range of {', '.join(map(str, DASHBOARD_RANGES))} days.", code="range_invalid")
        # Whole store-time days ending today: [start, end) in UTC.
        today = (utcnow() + STORE_TZ).date()
        first_day = today - timedelta(days=days - 1)
        start = datetime.combine(first_day, datetime.min.time()) - STORE_TZ
        end = start + timedelta(days=days)
        prev_start = start - timedelta(days=days)

        revenue, orders = self.repo.sales_totals(start, end)
        revenue_prev, orders_prev = self.repo.sales_totals(prev_start, start)
        daily = self.repo.daily_sales(start, end)
        series = []
        for i in range(days):
            day: date = first_day + timedelta(days=i)
            r, n = daily.get(day, (ZERO, 0))
            series.append(DailyPointOut(date=day, revenue=r, orders=n))

        return DashboardOut(
            days=days,
            timezone=f"UTC{STORE_UTC_OFFSET}",
            kpis=KpiOut(
                revenue=revenue,
                revenue_previous=revenue_prev,
                orders=orders,
                orders_previous=orders_prev,
                average_order_value=money(revenue / orders) if orders else ZERO,
                new_customers=self.repo.new_customers(start, end),
                new_customers_previous=self.repo.new_customers(prev_start, start),
                awaiting_payment=self.repo.awaiting_payment(),
            ),
            series=series,
            status_counts=[StatusCountOut(status=s, count=n) for s, n in sorted(self.repo.status_counts(start, end), key=lambda x: -x[1])],
            top_products=[
                TopProductOut(product_id=pid, name=name, sku=sku, units=u, revenue=r)
                for pid, name, sku, u, r in self.repo.top_products(start, end)
            ],
            low_stock=[LowStockOut(id=i, name=n, sku=s, available=a) for i, n, s, a in self.repo.low_stock()],
            recent_orders=[
                RecentOrderOut(
                    order_number=o.order_number,
                    customer=name or o.shipping_address.get("fullName") or o.contact_email,
                    grand_total=o.grand_total,
                    status=o.status.value,
                    created_at=o.created_at,
                )
                for o, name in self.repo.recent_orders()
            ],
        )

    # ---------- products ----------

    def list_products(
        self,
        *,
        q: str | None,
        category: str | None,
        status: ProductStatusFilter,
        stock: StockFilter,
        sort: ProductSortKey,
        page: int,
        page_size: int,
    ) -> AdminProductPage:
        items, total = self.repo.product_page(q=q, category=category, status=status, stock=stock, sort=sort, page=page, page_size=page_size)
        return AdminProductPage(
            items=[_product_summary(p) for p in items],
            page=page,
            page_size=page_size,
            total=total,
            total_pages=_page_count(total, page_size),
        )

    def _product(self, product_id: int) -> Product:
        product = self.repo.product(product_id)
        if product is None:
            raise NotFoundError("Product not found.", code="product_not_found")
        return product

    def get_product(self, product_id: int) -> AdminProductOut:
        return _product_out(self._product(product_id))

    def _brand(self, name: str) -> Brand:
        name = " ".join(name.split())
        brand = self.repo.brand_by_name(name)
        if brand is not None:
            return brand
        base = slugify(name) or "brand"
        slug, n = base, 2
        while self.repo.brand_slug_taken(slug):
            slug, n = f"{base}-{n}", n + 1
        brand = Brand(name=name, slug=slug)
        self.session.add(brand)
        self.session.flush()
        return brand

    def _check_image_url(self, url: str) -> None:
        # Images must be site files ("/images/...") or uploads served by this API; the storefront can't load other hosts.
        media = get_settings().media_base_url.rstrip("/") + "/"
        if not ((url.startswith("/") and not url.startswith("//")) or url.startswith(media)):
            raise UnprocessableError("Images must be uploaded here or be a path on the site, such as /images/….", code="image_url_invalid")

    def save_product(self, data: AdminProductIn, product_id: int | None = None) -> AdminProductOut:
        product = self._product(product_id) if product_id is not None else None
        slug = data.slug or slugify(data.name)
        if not slug:
            raise UnprocessableError("Enter a name or a URL slug with letters or digits.", code="slug_invalid")
        if (other := self.repo.product_by_slug(slug)) is not None and other is not product:
            raise ConflictError("Another product already uses this URL slug.", code="slug_taken")
        if (other := self.repo.product_by_sku(data.sku)) is not None and other is not product:
            raise ConflictError("Another product already uses this SKU.", code="sku_taken")
        category = self.repo.category_by_slug(data.category)
        if category is None:
            raise UnprocessableError("Choose an existing category.", code="category_invalid")
        if data.compare_at_price is not None and data.compare_at_price <= data.price:
            raise UnprocessableError("The compare-at price must be higher than the price.", code="compare_at_invalid")
        for image in data.images:
            self._check_image_url(image.url)

        if product is None:
            product = Product(inventory=Inventory(quantity=0, reserved=0))
        elif data.quantity < product.inventory.reserved:
            raise ConflictError(
                f"{product.inventory.reserved} units are held by unpaid orders, so stock can't go below that.", code="stock_below_reserved"
            )

        brand = self._brand(data.brand)  # may insert a brand; done before the new product joins the session
        product.name = data.name
        product.slug = slug
        product.sku = data.sku
        product.brand = brand
        product.category = category
        product.price = data.price
        product.compare_at_price = data.compare_at_price
        product.description = data.description
        product.highlights = list(data.highlights)
        product.is_active = data.is_active
        product.is_featured = data.is_featured
        product.inventory.quantity = data.quantity
        product.specifications = [ProductSpecification(label=s.label, value=s.value, position=i) for i, s in enumerate(data.specifications)]
        product.images = [
            ProductImage(url=m.url, alt_text=m.alt, width=m.width, height=m.height, position=i) for i, m in enumerate(data.images)
        ]
        if product_id is None:
            self.session.add(product)
        try:
            self.session.flush()
        except IntegrityError as exc:  # a concurrent save took the slug or SKU
            raise ConflictError("Another product already uses this URL slug or SKU.", code="product_conflict") from exc
        self.session.refresh(product)
        return _product_out(product)

    def patch_product(self, product_id: int, data: AdminProductPatchIn) -> AdminProductSummaryOut:
        product = self._product(product_id)
        if data.is_active is not None:
            product.is_active = data.is_active
        if data.is_featured is not None:
            product.is_featured = data.is_featured
        if data.quantity is not None:
            if data.quantity < product.inventory.reserved:
                raise ConflictError(
                    f"{product.inventory.reserved} units are held by unpaid orders, so stock can't go below that.",
                    code="stock_below_reserved",
                )
            product.inventory.quantity = data.quantity
        self.session.flush()
        self.session.refresh(product)
        return _product_summary(product)

    def brands(self) -> list[BrandOut]:
        return [BrandOut(name=n, product_count=c) for n, c in self.repo.brands()]

    def categories(self) -> list[AdminCategoryOut]:
        return [AdminCategoryOut(slug=c.slug, name=c.name, is_active=c.is_active, product_count=n) for c, n in self.repo.categories()]

    # ---------- orders ----------

    def list_orders(self, *, q: str | None, status: str | None, page: int, page_size: int) -> AdminOrderPage:
        if status is not None and status not in {s.value for s in OrderStatus}:
            raise UnprocessableError("Unknown order status.", code="status_invalid")
        rows, total = self.repo.order_page(q=q, status=status, page=page, page_size=page_size)
        return AdminOrderPage(
            items=[
                AdminOrderSummaryOut(
                    order_number=o.order_number,
                    status=o.status.value,
                    customer_name=name or o.shipping_address.get("fullName") or o.contact_email,
                    contact_email=o.contact_email,
                    item_count=sum(i.quantity for i in o.items),
                    grand_total=o.grand_total,
                    created_at=o.created_at,
                )
                for o, name in rows
            ],
            page=page,
            page_size=page_size,
            total=total,
            total_pages=_page_count(total, page_size),
        )

    def _order_out(self, order: Order) -> AdminOrderOut:
        user = self.repo.user(order.user_id) if order.user_id else None
        return AdminOrderOut(
            **to_order_out(order).model_dump(),
            customer=CustomerRefOut(id=user.id, full_name=user.full_name, email=user.email) if user else None,
            next_statuses=[s.value for s in ORDER_TRANSITIONS[order.status]],
        )

    def get_order(self, order_number: str) -> AdminOrderOut:
        order = self.orders.get_by_number(order_number)
        if order is None:
            raise NotFoundError("Order not found.", code="order_not_found")
        return self._order_out(order)

    def set_order_status(self, order_number: str, status: str) -> AdminOrderOut:
        """Moves an order along its lifecycle, with the matching stock effects:

        pending → paid: the held units become sold (on-hand and held both drop).
        pending → cancelled: held units and the coupon use are released, as when a customer cancels.
        paid/processing → refunded: the goods never left, so the units go back on hand.
        delivered → refunded: returned goods are not restocked automatically; adjust stock after inspection.
        Money is never moved here: refunds are issued through the payment provider.
        """
        try:
            target = OrderStatus(status)
        except ValueError:
            raise UnprocessableError("Unknown order status.", code="status_invalid") from None
        order = self.orders.get_by_number(order_number, for_update=True)
        if order is None:
            raise NotFoundError("Order not found.", code="order_not_found")
        if target not in ORDER_TRANSITIONS[order.status]:
            raise ConflictError(
                f"An order that is {order.status.value.replace('_', ' ')} can't be marked {target.value.replace('_', ' ')}.",
                code="status_transition_invalid",
            )

        now = utcnow()
        lines = [(i.product_id, i.quantity) for i in order.items if i.product_id is not None]
        if target is OrderStatus.CANCELLED:
            cancel_unpaid(self.orders, self.coupons, order)
        elif target is OrderStatus.PAID:
            self.orders.lock_inventory(sorted(pid for pid, _ in lines))
            for pid, qty in lines:
                if not self.orders.consume_reserved(pid, qty):
                    raise ConflictError(
                        "The stock held for this order no longer matches. Check the product's stock.", code="stock_mismatch"
                    )
            order.paid_at = now
        elif target is OrderStatus.REFUNDED and order.status in (OrderStatus.PAID, OrderStatus.PROCESSING):
            self.orders.lock_inventory(sorted(pid for pid, _ in lines))
            for pid, qty in lines:
                self.orders.restock(pid, qty)
        if target is not OrderStatus.CANCELLED:
            order.status = target
        self.session.flush()
        return self._order_out(order)

    # ---------- customers ----------

    def list_customers(self, *, q: str | None, role: str | None, page: int, page_size: int) -> AdminCustomerPage:
        rows, total = self.repo.customer_page(q=q, role=role, page=page, page_size=page_size)
        return AdminCustomerPage(
            items=[self._customer_out(u, n, s) for u, n, s in rows],
            page=page,
            page_size=page_size,
            total=total,
            total_pages=_page_count(total, page_size),
        )

    @staticmethod
    def _customer_out(u: User, orders: int, spent: Decimal) -> AdminCustomerOut:
        return AdminCustomerOut(
            id=u.id,
            full_name=u.full_name,
            email=u.email,
            phone=u.phone,
            role=u.role.name,
            is_active=u.is_active,
            order_count=orders,
            total_spent=spent,
            created_at=u.created_at,
            last_login_at=u.last_login_at,
        )

    def patch_customer(self, user_id: int, data: CustomerPatchIn, acting_admin: User) -> AdminCustomerOut:
        user = self.repo.user(user_id)
        if user is None:
            raise NotFoundError("Customer not found.", code="customer_not_found")
        if user.id == acting_admin.id and not data.is_active:
            raise ConflictError("You can't deactivate your own account.", code="cannot_deactivate_self")
        user.is_active = data.is_active
        if not data.is_active:
            # Ends every sign-in at once; the access-token check also rejects inactive accounts.
            AuthSessionRepository(self.session).revoke_all_for_user(user.id, "deactivated", utcnow())
        self.session.flush()
        rows, _ = self.repo.customer_page(q=user.email, role=None, page=1, page_size=1)
        _, orders, spent = rows[0] if rows else (user, 0, ZERO)
        return self._customer_out(user, orders, spent)

    # ---------- coupons ----------

    def patch_coupon(self, coupon_id: int, data: CouponPatchIn) -> CouponOut:
        coupon = self.coupons.get(coupon_id, for_update=True)
        if coupon is None:
            raise NotFoundError("Coupon not found.", code="coupon_not_found")
        fields = data.model_fields_set
        if "is_active" in fields and data.is_active is not None:
            coupon.is_active = data.is_active
        if "description" in fields:
            coupon.description = data.description
        if "usage_limit" in fields:
            if data.usage_limit is not None and data.usage_limit < coupon.used_count:
                raise UnprocessableError(f"This coupon has already been used {coupon.used_count} times.", code="usage_limit_invalid")
            coupon.usage_limit = data.usage_limit
        if "ends_at" in fields:
            ends_at = _naive_utc(data.ends_at)
            if ends_at and coupon.starts_at and ends_at <= coupon.starts_at:
                raise UnprocessableError("The end time must be after the start time.", code="coupon_window_invalid")
            coupon.ends_at = ends_at
        self.session.flush()
        return CouponOut.model_validate(coupon)
