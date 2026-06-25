"""Platform sync tasks.

Phase 1 ships these as logging-only stubs so the beat schedule has something
real to call. Phase 4 (YouTube) and Phase 5 (Instagram) implement the bodies.

Sync tiers reflect data velocity (see /docs/API_INTEGRATION.md):

  hot     <48h old        every 5 min      live performance window
  warm    2–30 days       hourly           recent content, slower-moving
  cold    >30 days        every 6 hours    historical reference
  archive daily aggregate 03:00 IST daily  roll up the day's data
"""
from __future__ import annotations

import structlog

from celery_app.worker import celery_app

log = structlog.get_logger(__name__)


@celery_app.task(name="celery_app.tasks.sync.sync_hot_tier", bind=True, max_retries=3)
def sync_hot_tier(self) -> dict[str, str]:
    """Sync content <48 hours old across all platforms.

    Phase 1: no-op stub. Phase 4/5 will fan out to per-account sync subtasks.
    """
    log.info("sync.hot.start", attempt=self.request.retries)
    # TODO(phase-4): enumerate accounts, fan out to per-account sync tasks.
    # TODO(phase-5): same for instagram.
    log.info("sync.hot.complete", note="phase-1 stub")
    return {"tier": "hot", "status": "stub"}


@celery_app.task(name="celery_app.tasks.sync.sync_warm_tier", bind=True, max_retries=3)
def sync_warm_tier(self) -> dict[str, str]:
    """Sync content 2–30 days old."""
    log.info("sync.warm.start", attempt=self.request.retries)
    log.info("sync.warm.complete", note="phase-1 stub")
    return {"tier": "warm", "status": "stub"}


@celery_app.task(name="celery_app.tasks.sync.sync_cold_tier", bind=True, max_retries=3)
def sync_cold_tier(self) -> dict[str, str]:
    """Sync content >30 days old."""
    log.info("sync.cold.start", attempt=self.request.retries)
    log.info("sync.cold.complete", note="phase-1 stub")
    return {"tier": "cold", "status": "stub"}


@celery_app.task(name="celery_app.tasks.sync.sync_archive_tier", bind=True, max_retries=3)
def sync_archive_tier(self) -> dict[str, str]:
    """Daily archive roll-up. Runs once per day at 03:00 IST."""
    log.info("sync.archive.start", attempt=self.request.retries)
    log.info("sync.archive.complete", note="phase-1 stub")
    return {"tier": "archive", "status": "stub"}
