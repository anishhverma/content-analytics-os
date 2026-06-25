"""AI / Anthropic tasks.

Populated in Phase 13. Stubs exist so the `include=` list in the Celery app
doesn't fail import on a missing module.
"""
from __future__ import annotations

import structlog

from celery_app.worker import celery_app

log = structlog.get_logger(__name__)


@celery_app.task(name="celery_app.tasks.ai.generate_insight", bind=True, max_retries=2)
def generate_insight(self, content_id: str) -> dict[str, str]:
    """Generate AI insight for a content item. Phase 13 implements."""
    log.info("ai.generate_insight.stub", content_id=content_id)
    return {"content_id": content_id, "status": "stub"}
