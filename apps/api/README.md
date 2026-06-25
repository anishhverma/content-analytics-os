# @content-os/api

FastAPI backend for Content Analytics OS.

## Stack

- **FastAPI** (async, Python 3.12+) — chosen over Node.js for the data + AI workload
- **SQLAlchemy 2.0** async + **asyncpg** + **Alembic** migrations
- **Pydantic v2** for request/response validation
- **Redis** (cache + Celery broker + rate-limit storage)
- **Celery** task queue (workers live in `apps/worker/`)
- **httpx** + **tenacity** for resilient platform API calls
- **structlog** for structured JSON logs in prod, pretty logs in dev
- **Sentry** for error tracking

## Layout

```
apps/api/
├── pyproject.toml
├── Dockerfile
├── alembic.ini
├── alembic/                # migrations (Phase 2 onward)
│   └── versions/
└── app/
    ├── main.py             # FastAPI app, lifespan, middleware
    ├── api/
    │   └── v1/
    │       ├── router.py   # aggregates all v1 routes
    │       └── health.py   # /live + /ready
    ├── core/
    │   ├── config.py       # pydantic-settings, env loading
    │   └── logging.py      # structlog config
    ├── db/
    │   ├── base.py         # DeclarativeBase + mixins
    │   └── session.py      # async engine + get_db dependency
    ├── models/             # SQLAlchemy models  (Phase 2)
    ├── schemas/            # Pydantic request/response (per phase)
    ├── services/           # Domain logic, kept thin (per phase)
    ├── integrations/       # Platform clients
    │   ├── base/           # PlatformIntegration ABC + shared types
    │   ├── youtube/        # Phase 4
    │   └── instagram/      # Phase 5
    ├── ai/                 # Anthropic clients + prompts (Phase 13)
    └── utils/              # Encryption, helpers
```

## Endpoints (Phase 1)

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/health/live` | Liveness probe — process is up |
| GET | `/api/v1/health/ready` | Readiness — DB + Redis reachable |
| GET | `/docs` | Swagger UI (dev only) |
| GET | `/openapi.json` | OpenAPI schema (for type generation) |

Real endpoints land in subsequent phases: auth in Phase 3, platform OAuth in Phase 4/5, analytics endpoints in Phase 8+.

## Running locally

The API is normally started via `make dev` at the repo root (which uses docker-compose). To run standalone outside Docker:

```bash
cd apps/api
uv sync
uv run uvicorn app.main:app --reload --port 8000
```

You'll need Postgres and Redis reachable at the URLs in `.env`. Easiest: run just those via `docker compose up -d postgres redis`.

## Migrations

```bash
# Apply all pending migrations
make migrate

# Create a new migration after model changes
make migrate-create name="add brands table"

# Rollback the last migration
make migrate-down
```

Migrations run inside the `api` container so they pick up the same DB URL the app uses.

## Testing

```bash
make test-api
```

## Linting + formatting

```bash
make lint-api      # ruff check + mypy
make format-api    # ruff format + autofix
```

`pyproject.toml` configures ruff (linter + formatter), mypy (strict), and pytest. CI runs all three on every PR (set up in Phase 17).

## How the API talks to the rest

- **Web app** calls REST endpoints under `/api/v1/*`. Auth: `Authorization: Bearer <supabase-jwt>`.
- **Worker** imports models, sessions, and integration clients directly from the `app.*` package. Same code, different runtime.
- **Database** is Supabase Postgres in prod, vanilla postgres:16 in dev. Both speak the same SQL.
- **Platform APIs** (YouTube Data v3, YouTube Analytics, Meta Graph) are wrapped in `app.integrations.*` clients that implement a common `PlatformIntegration` protocol — see `/docs/API_INTEGRATION.md`.

## What this service does NOT do

- No request-time platform API calls during render paths (always async via worker).
- No business logic in routers (push to `services/`).
- No raw SQL outside `services/` or alembic migrations (everything via SQLAlchemy ORM).
- No scraping. Official APIs only.
