"""Aggregate all v1 endpoints under one router.

As we add features (auth, accounts, content, dashboard, etc.), each gets its own
module here and is included into `api_router`.
"""

from __future__ import annotations

from fastapi import APIRouter

from app.api.v1 import health

api_router = APIRouter()
api_router.include_router(health.router, tags=["meta"])

# Phase 3: api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
# Phase 3: api_router.include_router(users.router, prefix="/users", tags=["users"])
# Phase 4: api_router.include_router(integrations.router, prefix="/integrations", tags=["integrations"])
# Phase 7: api_router.include_router(dashboard.router, prefix="/dashboard", tags=["dashboard"])
# Phase 8: api_router.include_router(content.router, prefix="/content", tags=["content"])
# Phase 13: api_router.include_router(ai.router, prefix="/ai", tags=["ai"])
