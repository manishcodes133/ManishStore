from fastapi import APIRouter, status

from app.api.deps import AdminUser, CsrfProtected, DbSession
from app.schemas.commerce import CouponIn, CouponOut
from app.schemas.common import ErrorResponse
from app.services.checkout_service import CouponService

# Every route here requires the admin role. The full admin dashboard arrives in Phase 7.
router = APIRouter(
    prefix="/admin", tags=["Admin"], dependencies=[CsrfProtected], responses={401: {"model": ErrorResponse}, 403: {"model": ErrorResponse}}
)


@router.get("/coupons", response_model=list[CouponOut], summary="All coupons, newest first")
def list_coupons(_: AdminUser, db: DbSession) -> list[CouponOut]:
    return CouponService(db).list()


@router.post(
    "/coupons",
    response_model=CouponOut,
    status_code=status.HTTP_201_CREATED,
    responses={409: {"model": ErrorResponse}},
    summary="Create a coupon",
)
def create_coupon(payload: CouponIn, _: AdminUser, db: DbSession) -> CouponOut:
    return CouponService(db).create(payload)
