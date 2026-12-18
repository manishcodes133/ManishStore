"""products: index for the featured-first storefront sort

Revision ID: a7c3e91f0b24
Revises: 1e72e23e3886
Create Date: 2026-12-18 10:00:00.000000

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "a7c3e91f0b24"
down_revision: str | Sequence[str] | None = "1e72e23e3886"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # The default listing sorts active products featured-first, then by id (it was a filesort).
    op.create_index("ix_products_active_featured", "products", ["is_active", "is_featured", "id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_products_active_featured", table_name="products")
