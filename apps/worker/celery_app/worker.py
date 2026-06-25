"""Celery application + beat schedule.

This is the entrypoint for both the worker process (`celery -A celery_app.worker worker`)
and the beat scheduler (`celery -A celery_app.worker beat`). Same Celery app instance
is used by both, so they share config, queues, and the task registry.

Beat schedule scaffolds the sync tiers described in /docs/API_INTEGRATION.md:

  - Hot   (<48h old content): every 5 minutes
  - Warm  (2–30 days):        every hour
  - Cold  (>30 days):         every 6 hours
  - Archive (daily roll-up):  03:00 IST every day

The actual sync tasks are stubs in Phase 1 — they log and return. They get
real bodies in Phase 4 (YouTube) and Phase 5 (Instagram).
"""
from __future__ import annotations

import os
from celery import Celery
from celery.schedules import crontab

# ── Config loaded from env so the same code works in dev and prod. ───────────

BROKER_URL = os.environ.get("CELERY_BROKER_URL", "redis://localhost:6379/1")
RESULT_BACKEND = os.environ.get("CELERY_RESULT_BACKEND", "redis://localhost:6379/2")

# ── App instance ──────────────────────────────────────────────────────────────

celery_app = Celery(
    "content_analytics",
    broker=BROKER_URL,
    backend=RESULT_BACKEND,
    include=[
        # Tasks are auto-discovered from these modules at startup. Each phase
        # adds its own module here. Listed even when empty so wiring is explicit.
        "celery_app.tasks.health",
        "celery_app.tasks.sync",        # populated in Phase 4 / 5
        "celery_app.tasks.ai",          # populated in Phase 13
        "celery_app.tasks.reports",     # populated in Phase 14
        "celery_app.tasks.notifications",  # populated in Phase 15
    ],
)

# ── Behavioral config ────────────────────────────────────────────────────────

celery_app.conf.update(
    # Timezone — IST so beat times line up with India business hours.
    timezone="Asia/Kolkata",
    enable_utc=True,
    # Sensible defaults for an analytics workload.
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    task_track_started=True,
    task_time_limit=15 * 60,          # 15 min hard kill
    task_soft_time_limit=12 * 60,     # 12 min soft warning
    worker_prefetch_multiplier=1,      # fairer scheduling for long tasks
    worker_max_tasks_per_child=200,    # recycle to avoid memory growth
    broker_connection_retry_on_startup=True,
    # Result expiration so we don't fill Redis with stale task results.
    result_expires=60 * 60 * 24,       # 24h
    # Route different task families to dedicated queues so we can scale them
    # independently in production (e.g. give "sync" more concurrency).
    task_routes={
        "celery_app.tasks.sync.*": {"queue": "sync"},
        "celery_app.tasks.ai.*": {"queue": "ai"},
        "celery_app.tasks.reports.*": {"queue": "reports"},
        "celery_app.tasks.notifications.*": {"queue": "notifications"},
        "celery_app.tasks.health.*": {"queue": "default"},
    },
    task_default_queue="default",
)

# ── Beat schedule ────────────────────────────────────────────────────────────
# All schedule entries reference tasks that exist as stubs in Phase 1.
# When the tasks gain real bodies in later phases, the schedule already runs them.

celery_app.conf.beat_schedule = {
    # Heartbeat: confirms the worker + beat are actually wired up.
    "heartbeat-every-minute": {
        "task": "celery_app.tasks.health.heartbeat",
        "schedule": crontab(minute="*"),
        "options": {"queue": "default", "expires": 30},
    },
    # Sync tiers — task bodies arrive in Phase 4 / 5.
    "sync-hot-every-5min": {
        "task": "celery_app.tasks.sync.sync_hot_tier",
        "schedule": crontab(minute="*/5"),
        "options": {"queue": "sync", "expires": 240},
    },
    "sync-warm-hourly": {
        "task": "celery_app.tasks.sync.sync_warm_tier",
        "schedule": crontab(minute=15),
        "options": {"queue": "sync", "expires": 3000},
    },
    "sync-cold-every-6h": {
        "task": "celery_app.tasks.sync.sync_cold_tier",
        "schedule": crontab(minute=30, hour="*/6"),
        "options": {"queue": "sync", "expires": 21000},
    },
    "sync-archive-daily-3am-ist": {
        "task": "celery_app.tasks.sync.sync_archive_tier",
        "schedule": crontab(minute=0, hour=3),
        "options": {"queue": "sync"},
    },
}

if __name__ == "__main__":
    celery_app.start()
