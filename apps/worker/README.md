# @content-os/worker

Celery worker for Content Analytics OS background jobs.

## Why a separate app, not a process inside the API?

Same code, different runtime profile:

- The **API** is request/response, low-latency, sized for concurrent HTTP.
- The **worker** is throughput-oriented, runs long tasks (sync, AI generation, report PDF rendering), and gets scaled on a different curve (more concurrency, more memory, longer task timeouts).

Splitting them lets us scale each independently on Railway in production, set independent resource budgets, and crash one without taking the other down. They share Python dependencies and the database models, so the worker container is built from the API's Dockerfile and mounts the worker source alongside it.

## Layout

```
apps/worker/
└── celery_app/
    ├── __init__.py
    ├── worker.py         # Celery app + beat schedule
    └── tasks/
        ├── __init__.py
        ├── health.py     # heartbeat + ping (Phase 1)
        ├── sync.py       # platform sync stubs → Phase 4/5
        ├── ai.py         # Anthropic tasks   → Phase 13
        ├── reports.py    # PDF + scheduled  → Phase 14
        └── notifications.py # dispatch      → Phase 15
```

## Beat schedule (Phase 1, runs against stubs)

| Schedule | Task | Phase that fills in the body |
|---|---|---|
| Every 1 min | `health.heartbeat` | Phase 1 (live) |
| Every 5 min | `sync.sync_hot_tier` | Phase 4 / 5 |
| Every hour at :15 | `sync.sync_warm_tier` | Phase 4 / 5 |
| Every 6h at :30 | `sync.sync_cold_tier` | Phase 4 / 5 |
| Daily 03:00 IST | `sync.sync_archive_tier` | Phase 4 / 5 |

## How tasks import API code

The compose file mounts `apps/api` at `/app` and `apps/worker` at `/worker_src`, with `PYTHONPATH=/app:/worker_src`. Tasks can therefore do:

```python
from app.db.session import AsyncSessionFactory   # api package
from app.models.video import Video               # api package
from celery_app.worker import celery_app         # worker package
```

This avoids duplicating models and gives the worker a single source of truth.

## Running locally

`make dev` from the repo root brings the worker up alongside everything else. Logs:

```bash
docker logs -f cao-worker
```

You should see a `worker.heartbeat` log every minute.

## Manually triggering a task

```bash
docker exec -it cao-worker python -c "
from celery_app.tasks.health import ping
print(ping.delay('hello').get(timeout=5))
"
```

## Queues

Tasks are routed to dedicated queues (`sync`, `ai`, `reports`, `notifications`, `default`) so they can be scaled independently in production. Dev runs one worker consuming all queues.
