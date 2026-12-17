from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, PlainSerializer
from pydantic.alias_generators import to_camel

# Money crosses the wire as a JSON number (e.g. 84999.0). It is Decimal everywhere in Python.
MoneyOut = Annotated[Decimal, PlainSerializer(lambda v: float(v), return_type=float, when_used="json")]


# The database stores naive UTC timestamps (MySQL runs with time_zone=+00:00); send them as ISO 8601 with "Z".
UtcDatetime = Annotated[
    datetime,
    PlainSerializer(
        lambda v: (v if v.tzinfo else v.replace(tzinfo=UTC)).isoformat().replace("+00:00", "Z"), return_type=str, when_used="json"
    ),
]


class ApiModel(BaseModel):
    """Base for response schemas: snake_case in Python, camelCase in JSON."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


class Page[T](ApiModel):
    items: list[T]
    page: int
    page_size: int
    total: int
    total_pages: int


class ErrorResponse(BaseModel):
    detail: str
    code: str


class ApiInput(BaseModel):
    """Base for request bodies: accepts camelCase (from the site) or snake_case, rejects unknown fields."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid", str_strip_whitespace=True)
