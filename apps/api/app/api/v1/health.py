"""Health and readiness endpoints.

- /api/v1/health/live  → process is up (always 200 if reachable)
- /api/v1/health/ready → all dependencies are reachable

Readiness always returns 200 with a payload describing each dependency. We
deliberately do NOT return 503 on degraded readiness — that's because Railway
and similar platforms restart containers on repeated 503s, and we'd rather
keep the API serving cached / partial responses than thrash. Load balancers
that need a strict ready signal can check `body.status == "ok"`.
"""

from __future__ import annotations

from typing import Literal

import redis.asyncio as redis_async
import structlog
from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import text

from app.core.config import settings
from app.db.session import async_engine

router = APIRouter()
log = structlog.get_logger(__name__)


class LivenessResponse(BaseModel):
    status: Literal["ok"]
    service: str = "content-analytics-api"
    version: str = "0.1.0"


class ReadinessResponse(BaseModel):
    """Readiness payload.

    `status` is `ok` when all checks pass, `degraded` if any check fails.
    `checks` carries per-dependency state, with values `ok` or `error: <ExceptionName>`.
    """

    status: Literal["ok", "degraded"]
    service: str = "content-analytics-api"
    version: str = "0.1.0"
    checks: dict[str, str]


@router.get("/health/live", response_model=LivenessResponse)
async def live() -> LivenessResponse:
    """Liveness probe — is the process up?"""
    return LivenessResponse(status="ok")


@router.get("/health/ready", response_model=ReadinessResponse)
async def ready() -> ReadinessResponse:
    """Readiness — verifies the API can reach Postgres and Redis."""
    checks: dict[str, str] = {}
    overall: Literal["ok", "degraded"] = "ok"

    # Database
    try:
        async with async_engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except Exception as exc:  # noqa: BLE001
        log.warning("health.ready.db_failed", error=str(exc), error_type=type(exc).__name__)
        checks["database"] = f"error: {type(exc).__name__}"
        overall = "degraded"

    # Redis
    redis_client: redis_async.Redis | None = None
    try:
        redis_client = redis_async.from_url(str(settings.redis_url))
        await redis_client.ping()
        checks["redis"] = "ok"
    except Exception as exc:  # noqa: BLE001
        log.warning("health.ready.redis_failed", error=str(exc), error_type=type(exc).__name__)
        checks["redis"] = f"error: {type(exc).__name__}"
        overall = "degraded"
    finally:
        if redis_client is not None:
            try:
                await redis_client.aclose()
            except Exception:  # noqa: BLE001
                pass

    return ReadinessResponse(status=overall, checks=checks)
