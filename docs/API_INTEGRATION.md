# Platform API integration strategy

How we talk to YouTube, Instagram, and (later) every other platform. The goal is to add a new platform with one new file and zero changes to the dashboard.

---

## 1. The abstraction

Every platform implements the same interface. Located at `apps/api/app/integrations/base/`:

```python
class PlatformIntegration(Protocol):
    code: str  # 'youtube', 'instagram', etc.

    async def begin_oauth(self, brand_id: UUID) -> OAuthInitResult: ...
    async def complete_oauth(self, code: str, state: str) -> Account: ...
    async def refresh_token(self, account: Account) -> None: ...

    async def fetch_account_stats(self, account: Account) -> AccountStats: ...
    async def fetch_audience(self, account: Account, since: date, until: date) -> AudienceSnapshot: ...

    async def list_recent_uploads(self, account: Account, since: datetime) -> list[UploadRef]: ...
    async def fetch_upload_metadata(self, upload_ref: UploadRef) -> UploadMetadata: ...
    async def fetch_upload_daily_metrics(self, upload_ref: UploadRef, date: date) -> DailyMetrics: ...
    async def fetch_upload_lifetime_metrics(self, upload_ref: UploadRef) -> LifetimeMetrics: ...
    async def fetch_upload_traffic_sources(self, upload_ref: UploadRef, date: date) -> list[TrafficSource]: ...
    async def fetch_upload_retention(self, upload_ref: UploadRef) -> RetentionCurve | None: ...
    async def fetch_upload_revenue(self, upload_ref: UploadRef, date: date) -> RevenueData | None: ...

    def supports(self, capability: Capability) -> bool: ...
```

`supports()` is critical: not every platform has retention curves or revenue. We ask the integration what it can do, then the sync engine only calls supported methods. Instagram saying "I don't have retention" is a clean no-op, not an exception.

The data classes (`AccountStats`, `DailyMetrics`, etc.) are Pydantic models with platform-agnostic fields. Each integration is responsible for mapping the platform's quirky response shape into them.

---

## 2. Capability matrix

What each integration commits to supporting in Phase 4–5:

| Capability                  | YouTube | Instagram | Facebook (later) | TikTok (later) |
|-----------------------------|:-------:|:---------:|:----------------:|:--------------:|
| OAuth                       |   ✅    |    ✅     |       ✅         |      ✅        |
| Account stats               |   ✅    |    ✅     |       ✅         |      ✅        |
| Audience demographics       |   ✅    |    ✅     |       ✅         |      ⚠️         |
| Upload metadata             |   ✅    |    ✅     |       ✅         |      ✅        |
| Daily metrics               |   ✅    |    ✅     |       ✅         |      ✅        |
| Lifetime metrics            |   ✅    |    ✅     |       ✅         |      ✅        |
| Traffic sources             |   ✅    |    ⚠️*    |       ⚠️         |      ❌        |
| Retention curve             |   ✅    |    ❌     |       ❌         |      ⚠️         |
| Revenue                     |   ✅    |    ❌     |       ⚠️         |      ❌        |
| Real-time concurrent viewers|   ⚠️**  |    ⚠️     |       ⚠️         |      ❌        |

\* IG offers limited source data (profile, hashtags, etc.) — not as rich as YouTube.  
\*\* YouTube's `concurrentViewers` is live-stream specific, not for VOD.

---

## 3. YouTube specifics

### APIs used

| API                            | Why                                                           | Quota cost                              |
|--------------------------------|---------------------------------------------------------------|-----------------------------------------|
| YouTube Data API v3            | Channel info, video metadata, video lists                     | 1 unit per read, ~100 per write         |
| YouTube Analytics API          | Daily metrics, retention, audience, revenue (monetary scope)  | 1 unit per query, no separate quota     |
| YouTube Reporting API (Phase 16) | Bulk historical exports as CSV                              | Free, but next-day delay                |

### Daily quota: 10,000 units default

A conservative plan per connected channel:
- Hot-set sync (every 5 min, ~12 videos): 12 reads × 288 ticks/day = 3,456 units
- Hourly detailed sync (~50 videos): 50 × 24 = 1,200 units
- Daily full sync (~500 videos paginated 50/page = 10 pages): 10 × 1 = 10 units (actually expensive when fetching `contentDetails` — call it 50 units total)
- Analytics queries: low — Analytics quota is separate

We stay under 5,000 units/day per channel by design. With three channels, we share the 10,000 quota, so we'll likely request a quota bump in Phase 4 (Google grants increases for legitimate use).

### Scopes requested

```
https://www.googleapis.com/auth/youtube.readonly
https://www.googleapis.com/auth/yt-analytics.readonly
https://www.googleapis.com/auth/yt-analytics-monetary.readonly
```

Read-only across the board. We never publish, edit, delete, or comment on the user's behalf.

### Idempotency keys

- Channels: `channelId` (e.g. `UCxxx`)
- Videos: `videoId` (e.g. `dQw4w9WgXcQ`)
- Metric rows: `(videoId, date)` uniqueness in `daily_metrics`

---

## 4. Instagram specifics

### APIs used

| API                          | Why                                                |
|------------------------------|----------------------------------------------------|
| Meta Graph API (v19+)        | Pages → Instagram Business accounts → media + insights |
| Webhooks (Phase 15)          | Push notifications on new media, optional         |

### Critical prerequisite

The Instagram accounts (Main, Reacts, Documentary) **must be Business or Creator accounts**, and **must be linked to a Facebook Page you administer**. The Graph API does not work with personal Instagram accounts. We'll verify this is set up before Phase 5 begins.

### Permissions requested

```
instagram_basic
instagram_manage_insights
pages_show_list
pages_read_engagement
business_management
```

Read-only. The `pages_read_engagement` permission requires Meta App Review for production access (Phase 5 sub-task).

### Rate limits

Instagram applies a per-user rate limit (200 calls per user per hour) and a platform-level rate limit. We respect both:
- Per-account budget: 150 calls/hour (75% of limit, leaves headroom)
- Backoff: exponential when we get `code: 4` (application limit) or `code: 17` (user limit)

### Idempotency keys

- IG Account: `IG user ID` (e.g. `17841400000000000`)
- Media: `media ID` (e.g. `17890000000000000`)

### A note on metrics

Instagram metric names changed in 2024. We use the v19+ vocabulary (`reach`, `impressions` is deprecated for many surfaces, `views` is the new standard for Reels). Our integration normalizes these to our internal names.

---

## 5. Sync engine

The engine that orchestrates all integrations. Lives in `apps/api/app/services/sync_service.py` and is invoked by Celery tasks in `apps/worker/celery_app/tasks/sync_tasks.py`.

### Sync tiers

We don't sync everything equally. Three tiers by recency:

| Tier      | Definition                          | Frequency        | What we pull                                                       |
|-----------|-------------------------------------|------------------|--------------------------------------------------------------------|
| **Hot**   | Uploaded < 48h ago                  | Every 5 min      | Lifetime metrics, latest daily metrics, real-time signals          |
| **Warm**  | Uploaded 2d–30d ago                 | Every hour       | Daily metrics for today + yesterday, audience, traffic sources     |
| **Cold**  | Uploaded > 30d ago                  | Every 6h         | Daily metrics for last 7d (for late-arriving data), lifetime sanity check |
| **Archive** | All time                          | Daily 03:00 IST  | Full historical sync, materialized view refresh                    |

### Job design

Each sync task:
1. Acquires a per-account lock in Redis (`lock:sync:{account_id}`, TTL 10 min). Prevents two workers double-pulling.
2. Resolves the platform integration via the registry.
3. Calls the integration methods, mapping platform errors to retryable / fatal.
4. Upserts to Postgres in a single transaction.
5. Writes a sync log row (`sync_runs` table — added in Phase 4 schema extension).
6. On error: classify (rate limit / auth / network / data) and either retry with backoff or surface as a notification.

### Backfill

Initial connection of an account triggers a backfill job that pulls ALL historical data. For a channel with 500 videos:
- ~500 metadata calls (50/page × 10 pages = 10 batched calls)
- ~500 × analytics for the full history (chunked by month to stay within response size limits)
- Estimated runtime: 10–30 minutes per channel, depending on age

Backfill is resumable. If it crashes at video 250/500, the next run picks up at 251.

---

## 6. Error handling

Three classes of errors, three responses:

| Class       | Examples                                                | Response                                                                |
|-------------|---------------------------------------------------------|-------------------------------------------------------------------------|
| Retryable   | 429 rate limit, 500 server error, network timeout       | Exponential backoff with jitter, max 5 retries, then surface            |
| Auth        | 401 / token revoked                                     | Try refresh_token once. If still 401, mark account `needs_reauth`, notify user. |
| Fatal       | 404 video deleted, 403 scope insufficient, malformed    | Log, write to `sync_errors` table, continue with other videos          |

We never silently swallow errors. Every error path either retries or surfaces.

---

## 7. Data normalization rules

Every integration must map its native fields to our internal `DailyMetrics` shape. Specific rules:

- **Views:** plain view count. For IG Reels, use `views` (formerly `plays`). For IG static posts, use `impressions` (where still available) or fallback to `reach`.
- **Watch time:** YouTube provides `estimatedMinutesWatched`. IG doesn't. Field nullable.
- **CTR:** YouTube provides `cardClickRate` and impressions for click-through; we compute `cardClickRate` for surfaces that have it. IG doesn't have CTR in the YouTube sense.
- **Engagement rate:** Computed as `(likes + comments + shares + saves) / reach`. Computed by us, never trusted from API.
- **Currency:** All revenue normalized to USD at source, with a `source_currency` field preserving the original. Display layer converts to user's preferred currency.
- **Timestamps:** All UTC in DB. Display layer converts to the org's timezone (default `Asia/Kolkata`).

---

## 8. Adding a new platform later

When we add Facebook in (say) Phase 20:

1. Create `apps/api/app/integrations/facebook/` with `client.py`, `auth.py`, `integration.py` (implementing the Protocol)
2. Register in `apps/api/app/integrations/registry.py`
3. Add a row to `platforms` table: `('facebook', 'Facebook', '#1877F2', ...)`
4. Add `facebook_posts` table (mirrors `videos`/`posts` pattern) via Alembic migration
5. Add Celery task variants (or — better — make existing sync tasks platform-agnostic so they call `integration.fetch_*` polymorphically)
6. UI: a single "Connect Facebook" button in `/accounts` — the UI is already generic over platforms

Estimated effort: 2–4 days per new platform. No dashboard changes. No comparison-engine changes. That's the payoff for the platform-agnostic data model.

---

## 9. Testing strategy

- **Unit tests:** Mock the HTTP layer (`httpx_mock`). Verify our integration correctly parses canned responses (real ones, captured and sanitized).
- **Integration tests:** Use a test Google + Meta account (Phase 17 setup) and run actual sync against a low-traffic test channel.
- **Contract tests:** When platforms change their API shapes (they will), our tests catch the diff. We pin to the API version in the client.

Captured response fixtures live in `apps/api/tests/fixtures/{youtube,instagram}/*.json`. Sanitized of any real account data before commit.
