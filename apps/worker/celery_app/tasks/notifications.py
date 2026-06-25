"""Notification dispatch tasks (email, in-app, eventually push). Phase 15."""
from __future__ import annotations

import structlog

from celery_app.worker import celery_app

log = structlog.get_logger(__name__)


@celery_app.task(name="celery_app.tasks.notifications.dispatch", bind=True, max_retries=3)
def dispatch(self, notification_id: str) -> dict[str, str]:
    log.info("notifications.dispatch.stub", notification_id=notification_id)
    return {"notification_id": notification_id, "status": "stub"}
