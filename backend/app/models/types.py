"""Shared column types."""

from decimal import Decimal
from enum import StrEnum

from sqlalchemy import Enum, Numeric
from sqlalchemy.types import TypeEngine

# Money is always DECIMAL(10,2) in INR; never float.
Money = Numeric(10, 2, asdecimal=True)
ZERO = Decimal("0.00")


def str_enum(enum_cls: type[StrEnum], name: str) -> TypeEngine[StrEnum]:
    """VARCHAR + CHECK constraint storing the enum *value* (e.g. "paid")."""
    return Enum(
        enum_cls,
        name=name,
        native_enum=False,
        create_constraint=True,
        length=32,
        values_callable=lambda e: [m.value for m in e],
        validate_strings=True,
    )
