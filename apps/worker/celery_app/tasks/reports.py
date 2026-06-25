"""Report generation tasks (PDF/email/scheduled). Phase 14."""
from __future__ import annotations

import structlog

from celery_app.worker import celery_app

log = structlog.get_logger(__name__)


@celery_app.task(name="celery_app.tasks.reports.generate_report", bind=True)
def generate_report(self, report_id: str) -> dict[str, str]:
    log.info("reports.generate.stub", report_id=report_id)
    return {"report_id": report_id, "status": "stub"}
