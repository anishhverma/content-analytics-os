# Architecture

This document describes the system design, the boundaries between components, and the reasoning behind every major choice. If you ever question why something is the way it is, the answer should be here.

---

## 1. Design principles

These principles drove every decision below. They override convenience.

1. **Multi-tenancy from day one.** Even though you are the only user today, the data model treats `organization` as a first-class entity. Adding a second org later is config, not a migration.
2. **Platform-agnostic data model.** A "piece of content" exists independently of where it's uploaded. YouTube and Instagram uploads are *instances* of the same content. This is what makes the cross-platform comparison feature trivial later instead of impossible.
3. **One source of truth per concern.** Auth lives in Supabase. Schema lives in Alembic. API contract lives in FastAPI's OpenAPI. The web app generates types from OpenAPI — it never hand-rolls API types.
4. **Idempotent ingestion.** Every sync job can be re-run safely. We use platform-native IDs as natural keys and upsert.
5. **Read fast, write whenever.** Dashboard reads must be sub-200ms. We achieve this through aggressive caching (Redis), materialized views (Postgres), and pre-computed daily rollups. Write paths (sync jobs) can be slow — the user never waits on them.
6. **AI is a feature, not the substrate.** The platform works without any AI. AI insights are layered on top. If Anthropic goes down, the dashboard still functions.

---

## 2. System components

### 2.1 Web app (`apps/web`) — Next.js 14

- **Runtime:** Vercel Edge + Serverless
- **Rendering:** RSC (React Server Components) by default. Client components only where interactivity demands it (charts, filters, modals).
- **Data fetching:**
  - Server components fetch from FastAPI directly (server-to-server, no CORS, fast).
  - Client components use TanStack Query for cached, revalidated reads.
- **Auth:** Supabase SSR client. Middleware redirects unauthenticated users.
- **State:** Server state via TanStack Query. Client UI state (filters, modals) via Zustand. No Redux.
- **Why Next.js over a SPA:** SEO is not the driver — *performance* and *streaming* are. The dashboard home page has 15+ KPI cards. RSC streams them as they resolve, instead of blocking on a single API call.

### 2.2 API (`apps/api`) — FastAPI

- **Runtime:** Railway (persistent container, autoscaled)
- **Pattern:** Layered architecture — `routers → services → repositories → models`
- **Async all the way:** SQLAlchemy 2.0 async + asyncpg. No sync DB calls.
- **OpenAPI:** Auto-generated. The web app's TypeScript types are generated from this — no drift possible.
- **JWT verification:** Supabase issues JWTs. FastAPI verifies them using Supabase's JWKS endpoint. No session storage on the API side.
- **Why FastAPI over Node.js/NestJS:** AI insights and prediction work needs pandas, numpy, scikit-learn. The Anthropic SDK has first-class Python support. Pydantic v2 gives us validation + serialization + OpenAPI for free. The cost of a polyglot stack is real (two language toolchains) but it's the right cost.

### 2.3 Worker (`apps/worker`) — Celery + Beat

- **Runtime:** Railway (separate service from the API)
- **Why separate from the API:** A sync job for 50 videos can take 30 seconds. We can't block API workers on that. Also, Celery scales independently.
- **Schedules (Celery Beat):**
  - Every 5 min: pull latest stats for videos published in the last 48h (the "hot" set)
  - Every hour: pull detailed metrics for videos published in last 30 days
  - Every 6 hours: pull historical metrics for the full back-catalog (paginated)
  - Daily 03:00 IST: generate AI insights, daily reports, refresh materialized views
  - Weekly Monday 04:00 IST: weekly report generation, audience demographics deep-pull
- **Job types:**
  - `sync.youtube.channel_stats` / `sync.youtube.video_stats`
  - `sync.instagram.account_insights` / `sync.instagram.media_insights`
  - `ai.daily_insights` / `ai.predict_viral`
  - `report.generate_pdf` / `report.email_daily`
  - `notification.detect_anomalies`

### 2.4 Database — Postgres via Supabase

- **Why Supabase:** Managed Postgres + Auth + Realtime + Storage in one provider. Faster setup than provisioning each separately. We are not locked in — it's standard Postgres underneath.
- **Schema strategy:**
  - SQLAlchemy models are the source of truth.
  - Alembic generates migrations.
  - RLS policies are written as raw SQL in Alembic migrations using `op.execute()`.
- **Partitioning plan (Phase 17, when needed):** `daily_metrics` and `audience_demographics` will be partitioned by month once they cross ~10M rows.
- **Indexing strategy:** Every foreign key is indexed. Every column used in `WHERE` or `ORDER BY` on the dashboard hot paths is indexed. Composite indexes for cross-platform queries like `(content_id, platform, captured_at)`.

### 2.5 Cache — Redis

Three logical roles, one Redis instance (separate DBs by index):

- **DB 0:** Application cache (response cache, dashboard KPIs with TTL)
- **DB 1:** Celery broker
- **DB 2:** Celery result backend
- **DB 3:** Rate limiting buckets (per platform, per account)

Cache keys are versioned: `v1:dashboard:home:{user_id}:{date}`. Bumping the version is the invalidation strategy when shape changes.

### 2.6 External integrations

All external APIs go through an **integration layer** (`apps/api/app/integrations/`) with a common base class:

```python
class PlatformIntegration(ABC):
    async def fetch_account_stats(self, account: Account) -> AccountStats: ...
    async def fetch_video_stats(self, video: Video) -> VideoStats: ...
    async def fetch_audience(self, account: Account) -> Audience: ...
    async def refresh_token(self, account: Account) -> None: ...
```

This is *the* abstraction that lets us add Facebook, X, LinkedIn, TikTok later without rewriting the dashboard. Each new platform = one new class implementing this interface + one new sync job. The data model, the cross-platform comparison, the AI insights — all of it just works.

### 2.7 AI layer (`apps/api/app/ai`)

- **Primary model:** Claude (Anthropic). Used for insights generation, chat assistant, title/thumbnail suggestions.
- **Why Claude:** Best reasoning quality for analysis tasks; strong with structured outputs; large context window for analyzing many videos at once.
- **Pattern:** AI insights are **batched and cached**. We do not call Claude on every dashboard render. Daily Celery job pre-computes the day's insights and stores them in `ai_insights` table. The dashboard reads from the table.
- **AI chat is the one exception** — it runs synchronously per user message, using RAG over the user's own data (we build a context window of relevant metrics + video metadata from Postgres).
- **Predictions** (viral probability, retention forecasts): These will use lightweight models (gradient boosting on tabular features) trained on the user's own data, not Claude. Phase 13 work.

---

## 3. Data flow — a video upload

To make this concrete, here's what happens when you publish "AI Bana Bhikhari" on YouTube and Instagram.

```
T+0:    You upload to YouTube Studio (we don't touch this).
T+5min: Celery Beat triggers `sync.youtube.video_stats` (hot set).
        Worker calls YouTube Data API → finds new video.
        Worker writes:
          - row in `content` (creates a new logical content piece)
          - row in `content_uploads` linking content → YouTube channel
          - row in `videos` with YouTube-specific fields (videoId, duration)
          - first row in `daily_metrics` (0 views, 0 likes...)
T+10min: You upload to Instagram Reels.
T+15min: Celery Beat triggers `sync.instagram.media_insights`.
         Worker finds new media. The worker (or the AI matcher) detects
         it's the same content as the YouTube upload (matching by title,
         publish date, and optionally an embedded hash).
         Worker writes:
          - row in `content_uploads` linking SAME content_id → Instagram account
          - row in `posts` with Instagram-specific fields
          - first row in `daily_metrics` for Instagram
T+1hr:  Stats accumulate. Every 5 min the hot-set sync updates `daily_metrics`
        for both platforms.
T+24hr: Daily AI job runs. It now has 24h of comparison data.
        Writes insights to `ai_insights`:
          - "AI Bana Bhikhari outperformed on Instagram (CTR +40%)"
          - "Retention dropped at 0:15 on YouTube — consider a hook rewrite"
        Dashboard shows the cross-platform comparison and AI verdict.
```

This is why the platform-agnostic `content` entity matters. Without it, "the same video on two platforms" is not a queryable concept.

---

## 4. Why FastAPI + Next.js instead of a single Next.js app

This is the most-asked architectural question for projects like this. Three reasons:

1. **AI/data workloads.** When we get to AI insights, predictions, and report generation, we're doing pandas/numpy/sklearn work. Doing that in serverless Node.js functions is painful — long cold starts, memory limits, no native scientific libraries. Python is the right tool.
2. **Background jobs.** Celery is the most mature task queue in any language. Next.js has no equivalent — you'd reach for BullMQ + a separate Node worker process, which is fine, but you're already running a separate worker service either way.
3. **Heavy long-running requests.** Generating a PDF report or running an AI chat query can take 5–30 seconds. Vercel serverless functions have a 60s hard timeout on Pro and 10s on Hobby. Railway containers don't.

The cost is real: two language stacks, two test runners, two linters. The benefit is much greater: every concern lives where the right tool exists.

---

## 5. Security model (overview — full detail in `AUTH_FLOW.md`)

- Supabase Auth issues JWTs. The web app stores them in HTTP-only cookies via `@supabase/ssr`.
- FastAPI verifies JWTs by fetching Supabase's JWKS on startup and caching it.
- Postgres Row Level Security policies enforce `org_id` isolation at the database layer — even if the API has a bug, the DB refuses to leak data across orgs.
- Platform OAuth tokens (YouTube refresh tokens, Instagram long-lived tokens) are encrypted at rest using `pgcrypto` with a key from Railway environment.
- Service role key (the bypass-RLS Supabase key) lives ONLY in the API and worker environment. Never in the web app, never in client code.
- All audit-relevant events (login, token refresh, account connection, report export) write to an `audit_logs` table.

---

## 6. Observability

- **Logs:** structured JSON via `structlog` in the API and worker. Stdout → Railway log drain.
- **Errors:** Sentry SDK in all three apps. Same DSN, different `service` tag.
- **Traces:** Sentry performance + OpenTelemetry hooks (Phase 17).
- **Metrics:** Phase 17 — Prometheus or Railway's built-in metrics if sufficient.
- **Dashboards:** No Grafana for Phase 1. Add when we have SLOs to track.

---

## 7. What we are explicitly NOT doing

Listing these so they don't creep in later:

- **No microservices.** API and worker are two services, full stop. No service mesh, no gRPC.
- **No GraphQL.** REST + OpenAPI is sufficient and far simpler. The dashboard does not need flexible client-driven queries.
- **No realtime websockets in Phase 1.** Real-time data is achieved via TanStack Query revalidation every N seconds. WebSockets get added in Phase 17 if we measure that polling is wasteful.
- **No Kubernetes.** Railway containers are enough until you hit ~$5k/mo on compute.
- **No scraping.** Ever. Only official APIs. Listed in the brief; restating.
- **No client-side platform API calls.** All YouTube/Instagram API calls go through the worker. The web app talks only to our API.
