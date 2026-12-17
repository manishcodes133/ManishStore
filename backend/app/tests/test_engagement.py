"""Newsletter and testimonials."""

from sqlalchemy import func, select

from app.models import NewsletterSubscriber
from app.models.enums import ReviewStatus, SubscriptionStatus

URL = "/api/v1/newsletter/subscriptions"


def test_subscribe_normalises_and_is_idempotent(client, db):
    first = client.post(URL, json={"email": "  Reader@Example.COM "})
    second = client.post(URL, json={"email": "reader@example.com"})
    assert first.status_code == second.status_code == 202
    assert first.json() == second.json()  # no way to tell whether an address was already subscribed
    assert db.scalar(select(func.count()).select_from(NewsletterSubscriber).where(NewsletterSubscriber.email == "reader@example.com")) == 1


def test_resubscribe_after_unsubscribe(client, db):
    db.add(NewsletterSubscriber(email="back@example.com", status=SubscriptionStatus.UNSUBSCRIBED))
    db.flush()
    client.post(URL, json={"email": "back@example.com"})
    sub = db.scalar(select(NewsletterSubscriber).where(NewsletterSubscriber.email == "back@example.com"))
    assert sub.status is SubscriptionStatus.SUBSCRIBED and sub.unsubscribed_at is None


def test_subscribe_validation(client):
    assert client.post(URL, json={"email": "not-an-email"}).status_code == 422
    assert client.post(URL, json={}).status_code == 422
    assert client.post(URL, content="nope", headers={"Content-Type": "application/json"}).status_code == 422


def test_featured_reviews_only_approved_high_ratings_with_first_name(client, make_review):
    assert client.get("/api/v1/reviews/featured").json() == []
    make_review("fittech-smartwatch-1-3-inch-amoled", 5, body="Accurate step count.", full_name="Rohan Kumar Mehta")
    make_review("soundbeats-speakers", 3, body="Fine.")
    make_review("samsung-television", 5, status=ReviewStatus.PENDING, body="Pending")
    body = client.get("/api/v1/reviews/featured").json()
    assert body == [
        {
            "id": body[0]["id"],
            "quote": "Accurate step count.",
            "author": "Rohan",
            "location": None,
            "productName": "Smartwatch, 1.3-inch AMOLED",
            "isSample": False,
        }
    ]
