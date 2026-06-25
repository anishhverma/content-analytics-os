# Roadmap

The full plan, broken into approvable phases. Each phase has a clear deliverable, a clear "done" state, and a list of what I'll need from you before starting.

Phase 1 (this one) lays the foundation. Phases 2–19 build the product on top.

---

## ✅ Phase 1 — Foundation (current)

**Goal:** A runnable monorepo skeleton with all infrastructure decisions made and documented.

**Ships:**
- Monorepo structure (web + api + worker + shared packages)
- Next.js 14 app initialized, boots to a landing page
- FastAPI app initialized, `/health` endpoint live, OpenAPI docs auto-generated
- Celery worker + Beat scheduler scaffold (no jobs yet)
- Docker Compose for local Postgres + Redis
- Alembic configured against Supabase Postgres (empty schema)
- All linters, formatters, type checkers, test runners wired
- Full documentation: architecture, roadmap, database plan, auth flow, API integration strategy
- `make` targets for every common task

**Needs from you:** Nothing yet.

**Done when:** `make dev` boots the full stack, `/health` returns 200, web app renders.

---

## Phase 2 — Database schema

**Goal:** Production schema for accounts, content, uploads, metrics, audience, revenue, retention, traffic sources, thumbnails, titles, experiments, team, categories, tags, reports, AI insights, predictions, notifications, audit logs.

**Ships:**
- Complete SQLAlchemy models (every table from `DATABASE_PLAN.md`)
- Alembic migration creating the full schema
- All indexes, constraints, foreign keys
- Row Level Security policies for org isolation
- Materialized view scaffolding for daily/weekly rollups (refreshable)
- Seed script for local dev (a synthetic brand with synthetic data)
- Repository pattern wrappers around each model

**Needs from you:** Nothing — schema is internal.

**Done when:** `make migrate` runs to completion; seed data loads; you can query the DB and see the shape.

---

## Phase 3 — Auth + RBAC + multi-tenancy

**Goal:** Real authentication, role-based access control, the org/user/role model.

**Ships:**
- Supabase Auth integration (email/password + Google OAuth)
- Login, signup, forgot-password, email verification pages
- Middleware: protected routes redirect to login
- Session management via `@supabase/ssr`
- JWT verification on FastAPI side (JWKS-based)
- Roles: `owner`, `admin`, `editor`, `writer`, `viewer`
- RBAC enforced at API layer (FastAPI dependency)
- RLS enforced at DB layer (org isolation)
- Audit log entries for auth events
- "Invite team member" flow (Phase 12 polishes this)

**Needs from you:** Supabase project URL, anon key, service role key.

**Done when:** You can sign up, log in, log out, hit a protected API endpoint with a valid JWT, get 401 without one.

---

## Phase 4 — YouTube integration

**Goal:** Connect YouTube channels, pull historical + current data.

**Ships:**
- OAuth 2.0 flow for YouTube (PKCE, refresh tokens stored encrypted)
- "Connect YouTube Channel" UI flow
- YouTube Data API v3 client wrapper
- YouTube Analytics API client wrapper
- Sync jobs:
  - Initial backfill (historical: all videos, all metrics)
  - Hot-set sync (every 5 min for videos < 48h old)
  - Hourly detailed sync
  - Daily full sync
- Rate limit handling (10k quota/day per project, we tune accordingly)
- Token refresh on 401
- Error handling, retries with exponential backoff

**Needs from you:** Google Cloud project with YouTube Data API v3 + Analytics API enabled, OAuth 2.0 client credentials (client ID + secret), channel IDs for Main / Reacts / Documentary.

**Done when:** Connect a channel via UI → backfill runs → `daily_metrics` populates with real data → hot-set updates every 5 min.

---

## Phase 5 — Instagram integration

**Goal:** Connect Instagram Business/Creator accounts, pull data.

**Ships:**
- Meta OAuth flow for Instagram Graph API
- Instagram Graph API client wrapper (Pages → IG Business accounts)
- Sync jobs (mirror YouTube pattern)
- Insights API integration (reach, impressions, profile views, story-specific metrics)
- Media insights (per-Reel, per-post)
- Audience demographics pull (weekly)

**Needs from you:** Meta for Developers app (Instagram Graph API + Pages permissions added), App ID + Secret, Instagram Business/Creator account IDs (Main, Reacts, Documentary) — each must be linked to a Facebook Page you control.

**Done when:** Same as Phase 4 but for Instagram.

---

## Phase 6 — Cross-platform content matcher

**Goal:** Automatically detect that the same content uploaded to multiple platforms is, in fact, the same content. This is the engine that powers the headline cross-platform comparison feature.

**Ships:**
- Title similarity scoring (normalized Levenshtein + embedding similarity)
- Publish-time proximity scoring (within 72h window)
- Optional perceptual hash matching (when we have access to the video file or thumbnail)
- "Unmatched uploads" review queue in the UI (you confirm/reject suggested matches)
- Manual "link these as the same content" override

**Needs from you:** Optional thumbnail / source-file uploads (for hash matching). Otherwise nothing.

**Done when:** A YouTube upload + Instagram Reels upload of the same video get auto-linked into one `content` row with two `content_uploads`.

---

## Phase 7 — Dashboard shell + Home page

**Goal:** The premium SaaS dashboard layout, plus the home page with all KPIs.

**Ships:**
- Layout: sidebar + topbar + content area, dark mode (Linear/Vercel-inspired)
- Navigation, command palette (⌘K)
- Home page with KPI cards:
  - Today / Yesterday / Last 7d / Last 28d / Monthly / Total views
  - Subscribers / Followers / Revenue / RPM
  - Best & Worst platform / video
  - Growth %, retention, engagement, CTR averages
  - Latest uploads, upcoming scheduled
  - Top countries, traffic sources
  - Real-time active videos
- All charts (Recharts)
- Skeleton loading states, error boundaries

**Needs from you:** Brand logos for each channel (if you want them rendered in the UI), preferred color accents.

**Done when:** Real data flows from API → dashboard renders < 200ms on subsequent loads.

---

## Phase 8 — Video Analytics page

**Goal:** Every video, searchable and filterable.

**Ships:**
- Video grid + list view
- Filters: date range, category, platform, brand, performance bucket
- Search (title + tags)
- Sorting (views, engagement, retention, revenue, recency)
- Video card: thumbnail, metrics, performance score, growth curve sparkline
- Video detail page: full metrics, retention curve, traffic sources, audience

**Done when:** You can find any video in < 3 keystrokes; filters compose cleanly.

---

## Phase 9 — Cross-platform comparison (the headline feature)

**Goal:** One screen, one piece of content, every platform compared side-by-side, with AI verdict.

**Ships:**
- Content detail page: top-level content metadata + tabs per platform
- Side-by-side metric comparison: views, retention, likes, comments, shares, watch time, engagement, growth
- Winner/loser callouts per metric
- AI recommendation: "Why X won, what to replicate"
- Time-series overlay charts (one line per platform, normalized)

**Done when:** "AI Bana Bhikhari" page shows YouTube vs Instagram side-by-side with a clear winner.

---

## Phase 10 — Content Library

**Goal:** Searchable catalog of every piece of content.

**Ships:**
- Library page with table + grid views
- Filters: writer, editor, category, tags, performance
- Topic/category/tag management (CRUD)
- Content lifecycle: draft → scheduled → published → archived
- Bulk operations (tag, categorize, assign)

**Done when:** Every content piece is findable and taggable.

---

## Phase 11 — Thumbnail & Title Analytics

**Goal:** Track what works.

**Ships:**
- Thumbnail versions table — store every thumbnail with metadata (color, faces, style)
- Title versions table — store every title alongside its CTR/views/retention
- Thumbnail A/B test framework (YouTube native + manual logging)
- Pattern analytics: best colors, best face positions, best title styles
- AI title suggestions (Phase 13 plugs into this)

**Done when:** You can answer "what title style has the highest average CTR" in one click.

---

## Phase 12 — Team management

**Goal:** Editors, writers, thumbnail designers, researchers — track who did what and how it performed.

**Ships:**
- Team members CRUD (with role)
- Content assignment (writer, editor, thumbnail designer per piece)
- Per-member performance scorecards
- Leaderboards
- Member detail page (their full output, their averages)

**Needs from you:** A list of your current team members (names + roles).

**Done when:** "Which editor's videos retain best" is a single query.

---

## Phase 13 — AI insights + AI chat

**Goal:** The intelligence layer.

**Ships:**
- Daily AI insights job (runs at 03:00 IST):
  - Patterns, mistakes, successes
  - Best upload time analysis
  - Topic trend detection (rising/declining)
  - Hook analysis (first 15s retention)
  - Retention pattern detection
  - Thumbnail/title style suggestions
  - Viral probability predictions (gradient-boosted model on tabular features)
  - Channel + platform health scores (composite 0–100)
- AI chat assistant page:
  - Per-message context window of relevant metrics
  - Conversation history persisted
  - Streaming responses
  - Source citations (which videos/metrics the answer uses)

**Needs from you:** Anthropic API key.

**Done when:** "Why did yesterday's video underperform?" returns a coherent, data-grounded answer in <8 seconds.

---

## Phase 14 — Reports

**Goal:** Auto-generated, exportable reports.

**Ships:**
- Daily / Weekly / Monthly / Quarterly reports
- PDF generation (WeasyPrint server-side)
- CSV + Excel exports
- Scheduled email delivery (Phase 16 ties this to notifications)
- Report templates, branding (logo on report header)

**Needs from you:** Logo files in SVG/PNG.

**Done when:** A weekly PDF lands in your inbox every Monday at 06:00 IST.

---

## Phase 15 — Notifications

**Goal:** Proactive alerts on what matters.

**Ships:**
- Anomaly detection job (runs hourly): video exploding, CTR dropping, retention dropping, subscriber spike, revenue spike, missed upload, milestone reached
- Notification preferences UI (per type, per channel)
- Channels: in-app (a bell icon), email, optionally web push
- Notification history page

**Done when:** A video crossing 100k views in <24h triggers an alert within 5 min of the milestone.

---

## Phase 16 — Performance + observability

**Goal:** Sub-200ms reads, full observability.

**Ships:**
- Aggressive Redis caching on hot endpoints (with proper invalidation)
- Materialized view refresh schedules
- Sentry across all three apps
- Structured JSON logs
- Performance budget enforcement (Lighthouse CI on web app)
- Database query analysis (add missing indexes from real query plans)

**Needs from you:** Sentry account + DSN (optional but recommended).

**Done when:** P95 dashboard render is < 500ms on real data.

---

## Phase 17 — Testing + CI/CD

**Goal:** Confidence to deploy on Friday afternoon.

**Ships:**
- Backend: pytest unit + integration tests, factory_boy fixtures, target 80% coverage on services layer
- Frontend: Vitest unit tests, Playwright E2E for critical flows (login, connect channel, view dashboard)
- GitHub Actions:
  - On PR: lint, type check, test, build
  - On main: deploy to staging
  - On tag: deploy to production
- Database migration safety checks (no drops without confirmation)
- Preview deployments per PR

**Done when:** Pushing a PR triggers full CI; merging deploys.

---

## Phase 18 — Production deployment

**Goal:** Live on your domain.

**Ships:**
- Vercel project for `apps/web` with custom domain
- Railway services for `apps/api` and `apps/worker`
- Supabase production project (separate from dev)
- Environment-specific secrets configured
- DNS, SSL
- Backup strategy (Supabase daily backups + monthly off-site)
- Runbook for common incidents

**Needs from you:** Vercel account, Railway account, custom domain, decision on prod Supabase tier (Pro recommended once real data is in).

**Done when:** `https://yourdomain.com` loads the dashboard with real data.

---

## Phase 19 — Hardening + handover

**Goal:** Documentation, security audit, on-call runbook, the boring-but-critical stuff.

**Ships:**
- Threat model document
- Security audit checklist run
- Backup + restore tested
- Disaster recovery plan
- On-call runbook (what to do when X breaks)
- Architecture decision records (ADRs) for all major choices
- Team onboarding doc

**Done when:** A new engineer can join, read the docs, ship a feature in their first week.

---

## What we deliberately are NOT building

Listed so it's clear, and so you can override if you disagree:

- **A mobile app.** The web dashboard is responsive. Native mobile is a separate product.
- **A public-facing creator profile / portfolio.** This is an internal tool.
- **Comment moderation tools.** YouTube Studio and Instagram have these; rebuilding is out of scope.
- **Video editing / publishing tools.** This is analytics, not a production tool.
- **Multi-org SaaS commercialization.** Multi-org is in the data model; the marketing/billing/onboarding stack to actually sell it is not.
