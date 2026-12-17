from fastapi import APIRouter, status

from app.api.deps import DbSession
from app.schemas.engagement import NewsletterSubscribeIn, NewsletterSubscribeOut, TestimonialOut
from app.services.engagement_service import NewsletterService, ReviewService

router = APIRouter(tags=["Engagement"])


@router.post(
    "/newsletter/subscriptions",
    response_model=NewsletterSubscribeOut,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Subscribe an email address (same response whether new or existing)",
)
def subscribe(payload: NewsletterSubscribeIn, db: DbSession) -> NewsletterSubscribeOut:
    return NewsletterSubscribeOut(message=NewsletterService(db).subscribe(payload.email))


@router.get("/reviews/featured", response_model=list[TestimonialOut], summary="Approved 4–5 star reviews for the homepage")
def featured_reviews(db: DbSession) -> list[TestimonialOut]:
    return ReviewService(db).featured_testimonials(limit=3)
