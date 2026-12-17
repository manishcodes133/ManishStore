from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models import NewsletterSubscriber, Review
from app.models.enums import ReviewStatus


class NewsletterRepository:
    def __init__(self, session: Session):
        self.session = session

    def get_by_email(self, email: str) -> NewsletterSubscriber | None:
        return self.session.scalar(select(NewsletterSubscriber).where(NewsletterSubscriber.email == email))

    def add(self, subscriber: NewsletterSubscriber) -> None:
        self.session.add(subscriber)


class ReviewRepository:
    def __init__(self, session: Session):
        self.session = session

    def featured(self, min_rating: int, limit: int) -> list[Review]:
        stmt = (
            select(Review)
            .options(joinedload(Review.user), joinedload(Review.product))
            .where(Review.status == ReviewStatus.APPROVED, Review.rating >= min_rating)
            .order_by(Review.is_verified_purchase.desc(), Review.created_at.desc())
            .limit(limit)
        )
        return list(self.session.scalars(stmt).unique().all())
