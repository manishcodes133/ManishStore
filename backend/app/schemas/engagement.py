from pydantic import BaseModel, EmailStr, Field

from app.schemas.common import ApiModel


class NewsletterSubscribeIn(BaseModel):
    email: EmailStr = Field(max_length=254)


class NewsletterSubscribeOut(ApiModel):
    message: str


class TestimonialOut(ApiModel):
    id: int
    quote: str
    author: str
    location: str | None
    product_name: str | None
    is_sample: bool = False
