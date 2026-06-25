"""SQLAlchemy declarative base + mixins.

All ORM models inherit from `Base`. Mixins provide cross-cutting columns
(IDs, timestamps, soft-delete) consistently.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import DateTime, MetaData
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, declared_attr, mapped_column

# Naming convention so constraints and indexes get predictable names —
# critical for clean alembic migrations.
NAMING_CONVENTION: dict[str, str] = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    """Base class for all ORM models."""

    metadata = MetaData(naming_convention=NAMING_CONVENTION)

    # Pluralize table names by default. Models can override with __tablename__.
    @declared_attr.directive
    def __tablename__(cls) -> str:  # noqa: N805
        # CamelCase → snake_case (basic)
        name = cls.__name__
        return "".join(
            ("_" + c.lower() if c.isupper() and i > 0 else c.lower())
            for i, c in enumerate(name)
        ) + "s"


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class UUIDPrimaryKeyMixin:
    """Adds a UUID `id` primary key to a model."""

    id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )


class TimestampMixin:
    """Adds `created_at` and `updated_at` columns."""

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utcnow,
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utcnow,
        onupdate=_utcnow,
        nullable=False,
    )


class SoftDeleteMixin:
    """Adds a nullable `deleted_at` column. Queries should filter `deleted_at IS NULL`."""

    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        default=None,
    )


# Re-export commonly used names
__all__ = ["Base", "SoftDeleteMixin", "TimestampMixin", "UUIDPrimaryKeyMixin"]


# Future model imports go here so Alembic's autogenerate sees them.
# (Phase 2 will populate this aggressively.)
def _register_models() -> None:
    """Import all models so they register with Base.metadata.

    Empty in Phase 1. Phase 2 will fill this with actual model imports.
    """
    # from app.models import organization, user, brand, account, ...  # noqa: F401
    _: Any = None  # noqa: F841


_register_models()
