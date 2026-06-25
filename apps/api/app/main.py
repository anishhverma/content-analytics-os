"""FastAPI application entrypoint.

Run with:
    uvicorn app.main:app --reload

This module:
    1. Configures logging early
    2. Sets up the FastAPI app with lifespan (startup/shutdown hooks)
    3. Registers middleware (CORS, request ID, timing)
    4. Mounts the v1 router
    5. Initializes Sentry if configured
"""

from __future__ import annotations

import time
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import sentry_sdk
import structlog
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import ORJSONResponse
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.sqlalchemy import SqlalchemyIntegration

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.logging import configure_logging, get_logger

# Configure logging BEFORE anything else logs
configure_logging()
logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Application lifespan: runs on startup and shutdown."""
    logger.info(
        "api.startup",
        environment=settings.environment,
        debug=settings.debug,
    )

    # Sentry initialization
    if settings.sentry_dsn:
        sentry_sdk.init(
            dsn=settings.sentry_dsn,
            environment=settings.sentry_environment,
            integrations=[
                FastApiIntegration(transaction_style="endpoint"),
                SqlalchemyIntegration(),
            ],
            traces_sample_rate=0.1 if settings.is_production else 1.0,
            profiles_sample_rate=0.1 if settings.is_production else 1.0,
            send_default_pii=False,
        )
        logger.info("sentry.initialized", environment=settings.sentry_environment)

    # Future: warm caches, verify external service connectivity, etc.

    yield

    # Shutdown
    logger.info("api.shutdown")


app = FastAPI(
    title="Content Analytics OS — API",
    description="REST API for the Content Analytics dashboard. See /docs for interactive docs.",
    version="0.1.0",
    default_response_class=ORJSONResponse,
    docs_url="/docs" if not settings.is_production else None,
    redoc_url="/redoc" if not settings.is_production else None,
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

# ---- Middleware ---------------------------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID"],
)


@app.middleware("http")
async def request_context_middleware(request: Request, call_next):  # type: ignore[no-untyped-def]
    """Attach a request ID + timing to every request, bind it to log context."""
    request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())

    # Bind to structlog context for the duration of this request
    structlog.contextvars.clear_contextvars()
    structlog.contextvars.bind_contextvars(
        request_id=request_id,
        method=request.method,
        path=request.url.path,
    )

    start = time.perf_counter()
    try:
        response: Response = await call_next(request)
    except Exception:
        duration_ms = (time.perf_counter() - start) * 1000
        logger.exception("request.failed", duration_ms=round(duration_ms, 2))
        raise

    duration_ms = (time.perf_counter() - start) * 1000
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Response-Time-ms"] = f"{duration_ms:.2f}"

    # Log non-2xx at info, 2xx at debug to keep prod logs quiet
    log_method = logger.info if response.status_code >= 400 else logger.debug
    log_method(
        "request.completed",
        status_code=response.status_code,
        duration_ms=round(duration_ms, 2),
    )

    return response


# ---- Routers -----------------------------------------------------------

# Mounted at /api/v1 to match REST convention and what the web app + docker
# healthchecks expect. Versioning the prefix gives us room to introduce /api/v2
# later without breaking existing clients.
app.include_router(api_router, prefix="/api/v1")


# ---- Root --------------------------------------------------------------


@app.get("/", include_in_schema=False)
async def root() -> dict[str, str]:
    """Friendly root response for sanity checks."""
    return {
        "service": "content-analytics-api",
        "version": "0.1.0",
        "docs": "/docs",
        "health": "/api/v1/health/live",
    }
