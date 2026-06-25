# Content Analytics OS

A unified, AI-powered analytics platform for a multi-brand, multi-platform content operation. Replaces YouTube Studio, Instagram Insights, and spreadsheets with one operational dashboard.

> **Status:** Phase 1 — Foundation. The scaffold runs (`make dev`), but feature implementation begins in later phases. Each phase is gated by your explicit approval.

---

## What this is

This is not a dashboard. It's the **operating system** for a content team.

It ingests data from every connected platform (YouTube, Instagram today; Facebook, X, LinkedIn, TikTok later), normalizes it into a single data model, layers AI analysis on top, and surfaces the answers a content operator actually asks every day:

- Which video is exploding right now?
- Which platform did this piece of content win on?
- Which editor's videos retain the best?
- What should we post tomorrow?
- Why did yesterday's video underperform?

---

## Architecture at a glance

```
┌─────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│   Next.js Web   │────▶│   FastAPI (API)  │────▶│  PostgreSQL      │
│   (Vercel)      │     │   (Railway)      │     │  (Supabase)      │
└─────────────────┘     └──────────────────┘     └──────────────────┘
        │                       │   ▲                      ▲
        │                       ▼   │                      │
        │               ┌──────────────────┐               │
        │               │  Redis (cache +  │               │
        │               │  Celery broker)  │               │
        │               └──────────────────┘               │
        │                       ▲                          │
        │                       │                          │
        ▼                       │                          │
┌─────────────────┐     ┌──────────────────┐               │
│  Supabase Auth  │     │  Celery Workers  │───────────────┘
│  (JWT issuer)   │     │  (Railway)       │
└─────────────────┘     └──────────────────┘
                                │
                                ▼
                ┌───────────────────────────────┐
                │  External APIs                │
                │  • YouTube Data API v3        │
                │  • YouTube Analytics API      │
                │  • Instagram Graph API        │
                │  • Meta Graph API             │
                │  • Anthropic Claude (AI)      │
                └───────────────────────────────┘
```

See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for the full system design.

---

## Repository layout

```
content-analytics-os/
├── apps/
│   ├── web/        # Next.js 14 (App Router) — dashboard UI
│   ├── api/        # FastAPI — REST API, business logic
│   └── worker/     # Celery — scheduled sync jobs, AI batch jobs
├── packages/
│   └── shared-types/   # OpenAPI-generated TypeScript types (consumed by web)
├── infra/
│   └── docker/         # Production Dockerfiles, compose overrides
├── docs/
│   ├── ARCHITECTURE.md
│   ├── ROADMAP.md
│   ├── DATABASE_PLAN.md
│   ├── AUTH_FLOW.md
│   └── API_INTEGRATION.md
├── docker-compose.yml  # Local dev: postgres + redis + api + worker + web
├── Makefile            # All common commands (setup, dev, test, lint, migrate)
└── README.md
```

---

## Tech stack (locked in for Phase 1)

| Layer            | Choice                       | Why                                                                                  |
|------------------|------------------------------|--------------------------------------------------------------------------------------|
| Frontend         | Next.js 14 (App Router) + TS | Server components, streaming, edge-ready, best DX for dashboards                     |
| UI               | Tailwind v3 + shadcn/ui      | Owned components (not a library lock-in), Radix primitives, themable                 |
| Charts           | Recharts                     | Declarative, composable, integrates with React state                                 |
| State / data     | TanStack Query + Zustand     | Server-state vs client-state separation; battle-tested                               |
| Backend          | FastAPI (Python 3.12)        | Best fit for AI/data workloads, async, Pydantic v2, OpenAPI-native                   |
| ORM              | SQLAlchemy 2.0 (async)       | Mature, async-first, works with asyncpg                                              |
| Migrations       | Alembic                      | Standard for SQLAlchemy; raw SQL escape hatch for RLS                                |
| Database         | Postgres 15+ via Supabase    | Managed, RLS, realtime, auth — all under one roof                                    |
| Auth             | Supabase Auth                | JWT-based, OAuth providers built-in, RLS integration                                 |
| Cache + queue    | Redis 7                      | Cache, Celery broker, Celery result backend                                          |
| Background jobs  | Celery + Celery Beat         | Mature, supports cron schedules, retries, chains                                     |
| AI               | Anthropic Claude API         | Best-in-class reasoning for insights and chat                                        |
| Deployment       | Vercel (web) + Railway (api) | Web: edge + ISR. API + worker: persistent containers, Railway has Postgres + Redis  |
| Container        | Docker + docker-compose      | Local parity with production                                                         |
| Type sharing     | OpenAPI → openapi-typescript | One source of truth (FastAPI), auto-generated TS types for the web app              |
| Observability    | Sentry + structured logs     | Errors + traces in one place                                                         |

---

## Prerequisites

You need these installed locally before `make setup`:

- **Node.js 20+** and **pnpm 9+** (for the web app)
- **Python 3.12+** and **uv** (fast Python package manager) — `curl -LsSf https://astral.sh/uv/install.sh | sh`
- **Docker Desktop** (for local Postgres + Redis)
- **Supabase CLI** — `brew install supabase/tap/supabase` (or see docs)
- **Make** (already on macOS/Linux; Windows: use WSL2)
- **Git**

---

## Quick start

```bash
# 1. Clone and enter
git clone <your-repo-url> content-analytics-os
cd content-analytics-os

# 2. One-shot setup: installs all deps, copies .env files, starts docker services
make setup

# 3. Fill in .env files (see ENV_KEYS.md). For Phase 1, only the local-dev values are needed.

# 4. Run database migrations (creates an empty schema for Phase 1)
make migrate

# 5. Start everything (web on :3000, api on :8000, worker in background)
make dev

# 6. Verify
#    Web:  http://localhost:3000
#    API:  http://localhost:8000/health
#    Docs: http://localhost:8000/docs   (auto-generated OpenAPI)
```

---

## What's in Phase 1

Phase 1 ships a **runnable, empty platform**. No real data yet — that comes in Phase 2 (schema) and Phase 4–5 (platform integrations).

What you can verify today:

- ✅ Web app boots, renders a placeholder landing page
- ✅ API boots, `/health` returns `{"status": "ok"}`, `/docs` shows OpenAPI
- ✅ Postgres + Redis run in Docker, migrations run cleanly
- ✅ Worker connects to Redis, beat scheduler is ready (no jobs yet)
- ✅ All linters, type checkers, and test runners are wired
- ✅ Docker Compose brings up the full stack with one command

What's documented but NOT yet built:

- ⏳ Database schema (Phase 2)
- ⏳ Supabase Auth + RBAC (Phase 3)
- ⏳ YouTube + Instagram OAuth flows (Phase 4–5)
- ⏳ Dashboard UI, video pages, comparison engine (Phase 7+)

See [`ROADMAP.md`](./docs/ROADMAP.md) for the full phase breakdown.

---

## What I'll need from you (when each phase needs it)

I will not ask for any of this until the phase that uses it. Listed here only so you can start gathering.

| Phase | What I'll need                                                                                          |
|-------|---------------------------------------------------------------------------------------------------------|
| 2     | Nothing — schema is internal                                                                            |
| 3     | Supabase project URL + anon key + service role key (free tier is fine to start)                         |
| 4     | Google Cloud project with YouTube Data API v3 + YouTube Analytics API enabled, OAuth 2.0 client creds   |
| 4     | List of YouTube channel IDs (Main, Reacts, Documentary)                                                 |
| 5     | Meta for Developers app with Instagram Graph API + Pages permissions, App ID + Secret                   |
| 5     | Instagram Business/Creator account IDs (Main, Reacts, Documentary), connected to Facebook Pages         |
| 13    | Anthropic API key (for Claude — AI insights and chat)                                                   |
| 17    | Sentry DSN (optional but recommended)                                                                   |
| 19    | Vercel + Railway accounts, custom domain                                                                |

---

## License

Private / proprietary. All rights reserved.
