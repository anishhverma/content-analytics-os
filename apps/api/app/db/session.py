"""Async SQLAlchemy engine and session factory.

Usage in a FastAPI endpoint:

    from fastapi import Depends
    from sqlalchemy.ext.asyncio import AsyncSession
    from app.db.session import get_db

    @router.get("/things")
    async def list_things(db: AsyncSession = Depends(get_db)) -> list[Thing]:
        result = await db.execute(select(Thing))
        return list(result.scalars())
"""

from __future__ import annotations

from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import settings

# Engine: connection pooling, pre-ping to detect dead connections.
async_engine: AsyncEngine = create_async_engine(
    str(settings.database_url),
    echo=settings.debug and False,  # set True for SQL echo when debugging
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=20,
    pool_recycle=3600,  # recycle connections every hour (Supabase pooler closes idle ones)
)

AsyncSessionFactory = async_sessionmaker(
    bind=async_engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


async def get_db() -> AsyncIterator[AsyncSession]:
    """FastAPI dependency that yields a session per request.

    The session is committed on successful return, rolled back on exception,
    and always closed.
    """
    async with AsyncSessionFactory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
