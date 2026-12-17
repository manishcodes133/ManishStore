from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import NewsletterSubscriber
from app.models.enums import SubscriptionStatus
from app.repositories.engagement_repository import NewsletterRepository, ReviewRepository
from app.schemas.engagement import TestimonialOut


class NewsletterService:
    # Same answer whether or not the address was already subscribed, so the endpoint
    # can't be used to discover who is on the list.
    MESSAGE = "You're subscribed. Watch your inbox for new arrivals."

    def __init__(self, session: Session):
        self.session = session
        self.repo = NewsletterRepository(session)

    def subscribe(self, email: str, source: str = "website") -> str:
        email = email.strip().lower()
        existing = self.repo.get_by_email(email)
        if existing:
            if existing.status is SubscriptionStatus.UNSUBSCRIBED:
                existing.status = SubscriptionStatus.SUBSCRIBED
                existing.unsubscribed_at = None
            return self.MESSAGE
        try:
            with self.session.begin_nested():  # a concurrent duplicate insert must not fail the request
                self.repo.add(NewsletterSubscriber(email=email, source=source))
        except IntegrityError:
            pass
        return self.MESSAGE


class ReviewService:
    def __init__(self, session: Session):
        self.repo = ReviewRepository(session)

    def featured_testimonials(self, limit: int = 3) -> list[TestimonialOut]:
        return [
            TestimonialOut(
                id=r.id,
                quote=r.body,
                # First name only: never expose a customer's full name or address.
                author=(r.user.full_name.split() or ["Customer"])[0],
                location=None,
                product_name=r.product.name if r.product else None,
            )
            for r in self.repo.featured(min_rating=4, limit=limit)
        ]
