from typing import Annotated

from fastapi import APIRouter, Depends, File, Path, Query, UploadFile, status

from app.api.deps import AdminUser, DbSession, admin_user, csrf_protect
from app.core.config import get_settings
from app.integrations.cache import invalidate_catalog
from app.repositories.admin_repository import ProductSortKey, ProductStatusFilter, StockFilter
from app.schemas.admin import (
    AdminCategoryOut,
    AdminCustomerOut,
    AdminCustomerPage,
    AdminOrderOut,
    AdminOrderPage,
    AdminProductIn,
    AdminProductOut,
    AdminProductPage,
    AdminProductPatchIn,
    AdminProductSummaryOut,
    BrandOut,
    CouponPatchIn,
    CustomerPatchIn,
    DashboardOut,
    OrderStatusIn,
    UploadOut,
)
from app.schemas.commerce import CouponIn, CouponOut
from app.schemas.common import ErrorResponse
from app.services.admin_service import AdminService
from app.services.checkout_service import CouponService
from app.services.media_service import save_product_image

settings = get_settings()

# The admin check is a router dependency, so every route here requires the admin role, including ones added later.
# It runs before the CSRF check, so a signed-out request gets 401 and a customer gets 403.
router = APIRouter(
    prefix="/admin",
    tags=["Admin"],
    dependencies=[Depends(admin_user), Depends(csrf_protect)],
    responses={401: {"model": ErrorResponse}, 403: {"model": ErrorResponse}},
)

Search = Annotated[str | None, Query(max_length=100)]
PageNo = Annotated[int, Query(ge=1, le=10_000)]
PageSize = Annotated[int, Query(ge=1, le=100)]
NOT_FOUND = {404: {"model": ErrorResponse}}

# ---------- dashboard ----------


@router.get("/dashboard", response_model=DashboardOut, summary="Sales figures, charts and alerts for a period")
def dashboard(db: DbSession, days: Annotated[int, Query(description="7, 30 or 90")] = 30) -> DashboardOut:
    return AdminService(db).dashboard(days)


# ---------- products ----------


@router.get("/products", response_model=AdminProductPage, summary="All products, including archived ones")
def list_products(
    db: DbSession,
    q: Search = None,
    category: Annotated[str | None, Query(max_length=64)] = None,
    status_filter: Annotated[ProductStatusFilter, Query(alias="status")] = "all",
    stock: StockFilter = "all",
    sort: ProductSortKey = "updated",
    page: PageNo = 1,
    page_size: PageSize = 20,
) -> AdminProductPage:
    return AdminService(db).list_products(
        q=q, category=category, status=status_filter, stock=stock, sort=sort, page=page, page_size=page_size
    )


@router.post("/products", response_model=AdminProductOut, status_code=status.HTTP_201_CREATED, summary="Create a product")
def create_product(payload: AdminProductIn, db: DbSession) -> AdminProductOut:
    product = AdminService(db).save_product(payload)
    invalidate_catalog()
    return product


@router.get("/products/{product_id}", response_model=AdminProductOut, responses=NOT_FOUND, summary="One product, for editing")
def get_product(product_id: Annotated[int, Path(ge=1)], db: DbSession) -> AdminProductOut:
    return AdminService(db).get_product(product_id)


@router.put("/products/{product_id}", response_model=AdminProductOut, responses=NOT_FOUND, summary="Replace a product's details")
def update_product(product_id: Annotated[int, Path(ge=1)], payload: AdminProductIn, db: DbSession) -> AdminProductOut:
    product = AdminService(db).save_product(payload, product_id)
    invalidate_catalog()
    return product


@router.patch("/products/{product_id}", response_model=AdminProductSummaryOut, responses=NOT_FOUND, summary="Archive, feature or restock")
def patch_product(product_id: Annotated[int, Path(ge=1)], payload: AdminProductPatchIn, db: DbSession) -> AdminProductSummaryOut:
    product = AdminService(db).patch_product(product_id, payload)
    invalidate_catalog()
    return product


@router.get("/brands", response_model=list[BrandOut], summary="Brands, for the product form")
def list_brands(db: DbSession) -> list[BrandOut]:
    return AdminService(db).brands()


@router.get("/categories", response_model=list[AdminCategoryOut], summary="All categories, for the product form")
def list_categories(db: DbSession) -> list[AdminCategoryOut]:
    return AdminService(db).categories()


@router.post(
    "/uploads",
    response_model=UploadOut,
    status_code=status.HTTP_201_CREATED,
    responses={413: {"model": ErrorResponse}, 422: {"model": ErrorResponse}},
    summary="Upload a product image (JPEG, PNG, WebP or GIF; stored as WebP)",
)
def upload_image(file: Annotated[UploadFile, File()]) -> UploadOut:
    # Read one byte past the limit, so an oversized file is detected without reading all of it.
    return save_product_image(file.file.read(settings.max_upload_bytes + 1))


# ---------- orders ----------


@router.get("/orders", response_model=AdminOrderPage, summary="All orders, newest first")
def list_orders(
    db: DbSession,
    q: Search = None,
    status_filter: Annotated[str | None, Query(alias="status", max_length=32)] = None,
    page: PageNo = 1,
    page_size: PageSize = 20,
) -> AdminOrderPage:
    return AdminService(db).list_orders(q=q, status=status_filter, page=page, page_size=page_size)


@router.get("/orders/{order_number}", response_model=AdminOrderOut, responses=NOT_FOUND, summary="One order")
def get_order(order_number: Annotated[str, Path(max_length=24)], db: DbSession) -> AdminOrderOut:
    return AdminService(db).get_order(order_number)


@router.post(
    "/orders/{order_number}/status",
    response_model=AdminOrderOut,
    responses={**NOT_FOUND, 409: {"model": ErrorResponse}},
    summary="Move an order to its next status",
)
def set_order_status(order_number: Annotated[str, Path(max_length=24)], payload: OrderStatusIn, db: DbSession) -> AdminOrderOut:
    order = AdminService(db).set_order_status(order_number, payload.status)
    invalidate_catalog()  # cancelling or refunding can restock products
    return order


# ---------- customers ----------


@router.get("/customers", response_model=AdminCustomerPage, summary="Accounts with their order totals")
def list_customers(
    db: DbSession,
    q: Search = None,
    role: Annotated[str | None, Query(pattern="^(customer|admin)$")] = None,
    page: PageNo = 1,
    page_size: PageSize = 20,
) -> AdminCustomerPage:
    return AdminService(db).list_customers(q=q, role=role, page=page, page_size=page_size)


@router.patch("/customers/{user_id}", response_model=AdminCustomerOut, responses=NOT_FOUND, summary="Activate or deactivate an account")
def patch_customer(user_id: Annotated[int, Path(ge=1)], payload: CustomerPatchIn, admin: AdminUser, db: DbSession) -> AdminCustomerOut:
    return AdminService(db).patch_customer(user_id, payload, admin)


# ---------- coupons ----------


@router.get("/coupons", response_model=list[CouponOut], summary="All coupons, newest first")
def list_coupons(db: DbSession) -> list[CouponOut]:
    return CouponService(db).list()


@router.post(
    "/coupons",
    response_model=CouponOut,
    status_code=status.HTTP_201_CREATED,
    responses={409: {"model": ErrorResponse}},
    summary="Create a coupon",
)
def create_coupon(payload: CouponIn, db: DbSession) -> CouponOut:
    return CouponService(db).create(payload)


@router.patch("/coupons/{coupon_id}", response_model=CouponOut, responses=NOT_FOUND, summary="Pause, resume or change a coupon")
def patch_coupon(coupon_id: Annotated[int, Path(ge=1)], payload: CouponPatchIn, db: DbSession) -> CouponOut:
    return AdminService(db).patch_coupon(coupon_id, payload)
