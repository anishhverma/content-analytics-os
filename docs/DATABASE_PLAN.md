# Database plan

This is the schema design — entities, relationships, and the reasoning behind each one. Full DDL (column types, indexes, RLS policies) lands in Phase 2 migrations. Use this document to verify the model is right *before* we cement it.

> **Convention:** All tables use UUIDv7 primary keys (time-ordered, index-friendly). Timestamps are `timestamptz` in UTC. Soft-deletable tables get a `deleted_at` column. All tables have `created_at` and `updated_at`.

---

## 1. The conceptual model in one paragraph

An **organization** owns **brands**. Each brand has **accounts** on different **platforms** (a YouTube channel is an account, an Instagram page is an account). When you publish a video, you create one **content** row (the logical "piece of content") and one **content_upload** per platform you publish it on (the instance). Each `content_upload` has a **video** or **post** row with platform-specific fields. Performance over time is captured in **daily_metrics** (and several specialized time-series tables: audience, retention, traffic_sources, revenue). On top of all of this sit **categories**, **tags**, **team_members** + **assignments**, **thumbnails**, **titles**, **experiments**, **ai_insights**, **predictions**, **notifications**, **reports**, and **audit_logs**.

---

## 2. Entity-relationship overview

```
organizations ───┬─── users (via org_members)
                 │
                 └─── brands ──┬── accounts (per platform)
                               │       │
                               │       └── content_uploads ───┐
                               │              │                │
                               │              ├── videos       │
                               │              ├── posts        │
                               │              ├── daily_metrics│
                               │              ├── retention    │
                               │              ├── audience     │
                               │              ├── traffic_src  │
                               │              ├── revenue      │
                               │              └── thumbnails   │
                               │                 └── titles    │
                               │                               │
                               └── content ────────────────────┘  ← one logical content,
                                       │                            many uploads
                                       ├── content_tags
                                       ├── content_categories
                                       ├── assignments → team_members
                                       ├── ai_insights
                                       └── predictions
```

---

## 3. Tables (Phase 2 will ship migrations for each)

### Core tenancy

| Table              | Purpose                                                                                 |
|--------------------|-----------------------------------------------------------------------------------------|
| `organizations`    | Top-level tenant. Has `name`, `slug`, `timezone`, `default_currency`.                   |
| `users`            | Synced from Supabase Auth. Stores `id` (matches `auth.users.id`), `email`, `full_name`. |
| `org_members`      | Many-to-many: `user_id` × `org_id` × `role`. Roles: owner / admin / editor / writer / viewer. |
| `audit_logs`       | `org_id`, `actor_user_id`, `action`, `target_type`, `target_id`, `metadata` JSONB, `ip`, `created_at`. |

### Brands, platforms, accounts

| Table        | Purpose                                                                                                       |
|--------------|---------------------------------------------------------------------------------------------------------------|
| `brands`     | `org_id`, `name`, `slug`, `description`. Example rows: "Main", "Reacts", "Documentary".                       |
| `platforms`  | Enum-like table: `youtube`, `instagram`, `facebook`, `twitter`, `linkedin`, `tiktok`. Static data.            |
| `accounts`   | `brand_id`, `platform_id`, `external_account_id` (e.g. YouTube channel ID), `display_name`, `connected_at`, `encrypted_access_token`, `encrypted_refresh_token`, `token_expires_at`, `status`. |

**Why a separate `platforms` table** (instead of an enum column): when you add TikTok, you `INSERT INTO platforms` — no migration needed. Also, platform metadata (display name, brand color, icon URL) lives here.

### Content (the platform-agnostic core)

| Table              | Purpose                                                                                              |
|--------------------|------------------------------------------------------------------------------------------------------|
| `content`          | `org_id`, `brand_id`, `title` (canonical), `description`, `status` (draft/scheduled/published/archived), `topic`, `language`, `created_at`. **No platform-specific fields here.** |
| `content_uploads`  | `content_id`, `account_id`, `external_post_id` (YouTube videoId or IG media ID), `published_at`, `scheduled_for`, `permalink`. This is the join — one content, many uploads. |
| `categories`       | `org_id`, `name`, `slug`, `color`. Hierarchical via optional `parent_id`.                           |
| `content_categories` | Many-to-many between `content` and `categories`.                                                  |
| `tags`             | `org_id`, `name`, `slug`.                                                                            |
| `content_tags`     | Many-to-many.                                                                                        |

### Platform-specific upload details

These mirror what each platform actually returns. Don't try to force a unified schema for fields that only one platform has.

| Table     | Purpose                                                                                                                          |
|-----------|----------------------------------------------------------------------------------------------------------------------------------|
| `videos`  | One row per YouTube `content_upload`. Stores: `duration_seconds`, `is_short`, `made_for_kids`, `privacy_status`, `category_id` (YouTube's), `definition`, `caption_languages`, `default_audio_language`, `tags_raw` (YouTube's). |
| `posts`   | One row per Instagram `content_upload`. Stores: `media_type` (image/video/reel/carousel/story), `media_product_type`, `is_comment_enabled`, `caption`. |

When we add Facebook in the future, we add `facebook_posts`. Same pattern.

### Time-series metrics

Hot tables. Will be partitioned by month in Phase 16 once row counts justify it.

| Table                  | Grain                          | Purpose                                                                                                                              |
|------------------------|--------------------------------|--------------------------------------------------------------------------------------------------------------------------------------|
| `daily_metrics`        | (`content_upload_id`, `date`)  | Views, likes, comments, shares, saves (IG), watch_time_minutes, avg_view_duration_seconds, ctr, impressions, reach, engagement_rate. |
| `audience_demographics`| (`account_id`, `date`)         | Age + gender + country breakdowns. JSONB to handle different platform shapes.                                                       |
| `traffic_sources`      | (`content_upload_id`, `date`)  | Source name + views + watch_time. Source is platform-specific: YouTube has "Suggested videos", IG has "From profile".               |
| `retention_curves`     | (`content_upload_id`, `captured_at`) | Array of (`elapsed_ratio_pct`, `audience_retention_pct`). YouTube only initially. |
| `revenue`              | (`content_upload_id`, `date`)  | Estimated revenue, ad impressions, CPM, RPM. YouTube only initially.                                                                |
| `subscriber_history`   | (`account_id`, `date`)         | Subscriber/follower count, deltas (gained/lost), source breakdown JSONB.                                                            |

> **Daily grain rationale.** Platform APIs return daily breakdowns natively. Going finer (hourly) would multiply storage 24× for marginal value. Real-time "active right now" data is queried on-demand and cached for 5 min.

### Thumbnails & titles (for A/B and pattern analysis)

| Table        | Purpose                                                                                                                        |
|--------------|--------------------------------------------------------------------------------------------------------------------------------|
| `thumbnails` | `content_upload_id`, `version`, `url`, `is_active`, `uploaded_at`, `extracted_features` JSONB (dominant_colors, face_count, face_positions, has_text, text_density, brightness). |
| `titles`     | `content_upload_id`, `version`, `text`, `is_active`, `posted_at`, `extracted_features` JSONB (length, has_number, has_emoji, sentiment, style_tags). |
| `experiments`| `content_upload_id`, `type` (thumbnail/title), `variants` JSONB, `winner_id`, `status`, `started_at`, `ended_at`.              |

### Team & assignments

| Table          | Purpose                                                                                                            |
|----------------|--------------------------------------------------------------------------------------------------------------------|
| `team_members` | `org_id`, `user_id` (nullable — they don't need a login), `display_name`, `email`, `role` (editor/writer/designer/researcher), `joined_at`, `is_active`. |
| `assignments`  | `content_id`, `team_member_id`, `role`, `assigned_at`. So one content piece can have an editor + writer + designer. |

### AI layer

| Table             | Purpose                                                                                                          |
|-------------------|------------------------------------------------------------------------------------------------------------------|
| `ai_insights`     | `org_id`, `scope` (org/brand/account/content), `scope_id`, `type` (pattern/mistake/success/recommendation/etc), `title`, `body_md`, `confidence`, `data` JSONB, `generated_at`. |
| `ai_chat_sessions`| `user_id`, `title`, `created_at`.                                                                                |
| `ai_chat_messages`| `session_id`, `role` (user/assistant/system), `content`, `tokens_in`, `tokens_out`, `model`, `citations` JSONB.  |
| `predictions`     | `content_upload_id`, `type` (viral_probability/retention_forecast/etc), `value`, `confidence`, `model_version`, `predicted_at`. |
| `health_scores`   | `scope_id`, `scope` (channel/platform), `score` (0–100), `components` JSONB, `computed_at`.                     |

### Reports & notifications

| Table                  | Purpose                                                                                              |
|------------------------|------------------------------------------------------------------------------------------------------|
| `reports`              | `org_id`, `type` (daily/weekly/monthly/quarterly), `period_start`, `period_end`, `format`, `storage_url`, `status`, `generated_at`. |
| `report_schedules`     | `org_id`, `type`, `cron`, `recipients` (text[]), `is_active`.                                       |
| `notifications`        | `user_id`, `org_id`, `type`, `title`, `body`, `data` JSONB, `read_at`, `created_at`.                |
| `notification_preferences` | `user_id`, `type`, `channels` (in_app/email/push), `enabled`.                                  |

---

## 4. Key design decisions worth flagging

### 4.1 Why `content` exists separately from `videos`/`posts`

The brief says cross-platform comparison is **the most important feature**. That makes "the same piece of content on multiple platforms" the central concept of the entire data model. If we instead made `videos` and `posts` the top level (with no shared parent), every comparison query becomes a join-and-pray. Centering `content` makes those queries trivial:

```sql
-- Compare a content piece across all platforms
SELECT p.code, dm.views, dm.engagement_rate, ...
FROM content c
JOIN content_uploads cu ON cu.content_id = c.id
JOIN accounts a ON a.id = cu.account_id
JOIN platforms p ON p.id = a.platform_id
JOIN daily_metrics dm ON dm.content_upload_id = cu.id
WHERE c.id = $1
  AND dm.date BETWEEN $2 AND $3;
```

### 4.2 Why `daily_metrics` and not a metric-per-table

Two options:
- **A:** One wide row per `(content_upload_id, date)` with columns for views, likes, etc.
- **B:** Tall narrow table: `(content_upload_id, date, metric_name, value)`.

Going with A. Reasons: column-typed values are faster to aggregate, the metric set is bounded and known, and the dashboard hot paths do `SUM(views), AVG(retention)` which is much cheaper on wide rows. Tall is more flexible (no migration to add a metric) but the flexibility is unneeded — adding a metric is a column add, which is fast in Postgres.

### 4.3 Why upserts on natural keys

External IDs (YouTube videoId, Instagram media ID) are unique by definition. We make them the upsert target. Re-running a sync job 100 times = same result. No duplicates, no "did this row exist before" branching.

### 4.4 Why org-scoped row-level security

Even though you are one org today, RLS prevents any future bug (in code, in a custom SQL query, in an AI assistant generating SQL) from leaking data across orgs. Cost is near-zero (RLS adds a `WHERE org_id = current_org_id()` to every query). Benefit is large. We turn it on from Phase 2.

### 4.5 Why no `platform_id` denormalized onto `content_uploads`

We can get it via `account_id → accounts.platform_id`. Denormalizing it onto `content_uploads` would speed up cross-platform queries slightly but adds an integrity burden (the two values can drift). Skipping it for now; if dashboards become slow on it, we add it with a `CHECK` constraint.

---

## 5. Indexes (preview)

Every foreign key gets an index. Plus these query-specific composites (will be confirmed by `EXPLAIN ANALYZE` in Phase 2):

- `daily_metrics (content_upload_id, date DESC)` — time series queries
- `daily_metrics (date, content_upload_id)` — daily roll-ups
- `content_uploads (content_id)` — cross-platform comparison
- `content_uploads (account_id, published_at DESC)` — "latest uploads on this account"
- `videos (account_id, published_at DESC) WHERE is_short = true` — Shorts-only filter
- `accounts (brand_id, platform_id)` — brand × platform lookups
- `ai_insights (org_id, generated_at DESC, type)` — daily insights feed

---

## 6. Materialized views (Phase 7+)

These are read-optimized rollups, refreshed by the worker. Listed here so we keep them in mind during Phase 2 modeling.

- `mv_home_kpis_daily` — pre-computed home dashboard KPIs per org per day
- `mv_content_performance` — per-content aggregate across all platforms
- `mv_account_30d_trend` — 30-day rolling metrics per account
- `mv_team_member_scorecards` — per-team-member performance roll-ups
- `mv_thumbnail_pattern_stats` — average CTR by thumbnail feature combinations

---

## 7. What we will NOT store

Listed so we don't accidentally bloat:

- **Raw API responses long-term.** We extract, normalize, and discard. (Optionally: keep last response per account for debugging, with a 7-day TTL.)
- **Video files or thumbnails.** We store URLs (provided by the platforms). If we need our own copies later, we'll add Supabase Storage references.
- **Comment text.** Out of scope.
- **PII beyond what the platforms surface.** No emails, no phone numbers from audience members.
