# Authentication & authorization flow

This document specifies *exactly* how a request authenticates from the browser to the database, how OAuth flows for external platforms work, and where each piece of credential material lives. Phase 3 implements user auth; Phase 4/5 implements platform OAuth. This document is the contract.

---

## 1. Identity model

There are two distinct identity concepts:

1. **User identity** — humans logging into the dashboard. Handled by Supabase Auth.
2. **Platform credentials** — tokens our backend uses to call YouTube / Instagram on behalf of a connected account. Handled by us, encrypted at rest.

Never conflate these.

---

## 2. User authentication (Phase 3)

### 2.1 The login flow

```
┌────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  Browser   │     │  Next.js (SSR)   │     │  Supabase Auth  │
└─────┬──────┘     └────────┬─────────┘     └────────┬────────┘
      │                     │                        │
      │  GET /login         │                        │
      ├────────────────────▶│                        │
      │                     │                        │
      │  Login form         │                        │
      │◀────────────────────┤                        │
      │                     │                        │
      │  POST credentials   │                        │
      │  (server action)    │                        │
      ├────────────────────▶│  signInWithPassword    │
      │                     ├───────────────────────▶│
      │                     │                        │
      │                     │  JWT + refresh token   │
      │                     │◀───────────────────────┤
      │                     │                        │
      │  Set-Cookie         │                        │
      │  (httpOnly, secure) │                        │
      │◀────────────────────┤                        │
      │                     │                        │
      │  Redirect /dash     │                        │
      │◀────────────────────┤                        │
```

**Cookies:**
- `sb-access-token` — JWT, ~1 hour expiry
- `sb-refresh-token` — long-lived (Supabase manages rotation)
- Both are `HttpOnly`, `Secure`, `SameSite=Lax`, scoped to our domain

We use `@supabase/ssr` which handles cookie management correctly for Next.js App Router (both Server Components and Server Actions).

### 2.2 Calling the FastAPI backend (server-side)

When a Next.js Server Component or Server Action needs to call our API:

```typescript
const supabase = createServerClient(/* ... */)
const { data: { session } } = await supabase.auth.getSession()
const res = await fetch(`${API_URL}/v1/dashboard/home`, {
  headers: { Authorization: `Bearer ${session.access_token}` },
})
```

This is server-to-server inside the Vercel network. The JWT travels in the `Authorization` header. The browser never sees the token in a fetch — only in the cookie.

### 2.3 Calling the FastAPI backend (client-side)

For TanStack Query / interactive components:

- The web app exposes a thin Next.js Route Handler that proxies to FastAPI, attaching the JWT from cookies server-side.
- OR, where appropriate, server components fetch and pass data down as props.

We do not put `sb-access-token` in JavaScript-accessible storage. Ever.

### 2.4 JWT verification on FastAPI

FastAPI receives `Authorization: Bearer <jwt>`. It verifies in three steps:

1. **Signature** — using Supabase's JWKS (public keys), fetched once on startup and cached for 1 hour.
2. **Claims** — `aud == "authenticated"`, `iss == "<supabase-url>/auth/v1"`, `exp` not past.
3. **DB lookup** — get the user row from our `users` table (synced from `auth.users` via a Supabase trigger; we keep our own row so we can FK off it).

This is wrapped in a single FastAPI dependency:

```python
@app.get("/v1/me")
async def me(current_user: CurrentUser = Depends(require_user)):
    return current_user
```

If verification fails: `401 Unauthorized`. If user exists but doesn't have the required role: `403 Forbidden`.

### 2.5 Role-based access control

Roles live in `org_members.role` and are one of:

| Role     | Can do                                                                                  |
|----------|-----------------------------------------------------------------------------------------|
| owner    | Everything. Only one per org (the org creator). Can transfer ownership.                 |
| admin    | Everything except billing and ownership transfer. Manage members, connect accounts, etc.|
| editor   | View everything, edit content metadata, run reports, but cannot connect/disconnect accounts or invite members. |
| writer   | View everything, edit content they're assigned to.                                      |
| viewer   | Read-only.                                                                              |

Enforcement happens at two layers:

- **API layer** — FastAPI dependency `require_role("admin")`. Returns 403 if the user's role for the current org is below the threshold.
- **DB layer** — RLS policies on every table use `current_setting('app.current_org_id')` and `current_setting('app.current_user_role')`, set per-connection by the API.

This double enforcement is intentional. If we ship a bug in the API permission check, the DB still refuses to leak data. Defense in depth.

### 2.6 Multi-org membership

Users can belong to multiple orgs (relevant when you eventually invite an external editor who works for two creators). On login, we resolve the user's "current org" from a cookie (`current_org_id`), defaulting to their most recently used. Every API request includes the org context.

### 2.7 Audit logging

Every auth event writes to `audit_logs`:

- Login success / failure (failure includes IP, user agent)
- Password change
- 2FA enable/disable (Phase 17)
- Account connection / disconnection
- Member invitation / role change / removal
- Report export (because exports leave the system)

---

## 3. Platform OAuth (Phase 4 = YouTube, Phase 5 = Instagram)

This is a different flow from user login. Here we're getting tokens to call YouTube/Instagram on the user's behalf, scoped to a specific account.

### 3.1 YouTube OAuth (PKCE-enhanced server-side flow)

```
1. User clicks "Connect YouTube Channel" in the dashboard.
2. Web app server action calls FastAPI: POST /v1/integrations/youtube/init
3. FastAPI generates state (CSRF nonce) + PKCE code_verifier, stores them
   in Redis keyed by state with 10-min TTL, returns the auth URL:
   https://accounts.google.com/o/oauth2/v2/auth?
     client_id=...
     &redirect_uri=https://api.ourdomain.com/v1/integrations/youtube/callback
     &response_type=code
     &scope=https://www.googleapis.com/auth/youtube.readonly%20
            https://www.googleapis.com/auth/yt-analytics.readonly%20
            https://www.googleapis.com/auth/yt-analytics-monetary.readonly
     &access_type=offline
     &prompt=consent
     &state=...
     &code_challenge=...
     &code_challenge_method=S256
4. Browser redirects to Google. User picks the YouTube channel + grants.
5. Google redirects to our callback with ?code=...&state=...
6. FastAPI callback:
   a. Verifies state from Redis, retrieves code_verifier.
   b. Exchanges code for tokens (access_token + refresh_token).
   c. Calls YouTube Data API: GET /youtube/v3/channels?part=snippet&mine=true
      → gets the channel ID.
   d. Encrypts refresh_token using pgcrypto, stores in `accounts`.
   e. Triggers initial backfill Celery job.
   f. Redirects browser to /accounts?connected=youtube
```

**Why server-side flow (not implicit / browser-flow):** refresh tokens. Browser-side flows don't get them, which means re-prompting the user every hour.

**Token storage:**
- `refresh_token` — encrypted with `pgp_sym_encrypt(token, $ENCRYPTION_KEY)`. Decrypted only at the moment of use, server-side, in memory.
- `access_token` — cached in Redis with TTL matching token expiry. Never stored in Postgres.

**Token refresh:** On any API call that gets 401, refresh the token and retry once. Background job also refreshes proactively at T-5min before expiry for accounts that have recent activity.

### 3.2 Instagram OAuth (Meta Graph API)

Similar flow but with Meta's quirks:

```
1. User clicks "Connect Instagram".
2. Redirect to Facebook OAuth (because IG Business accounts are linked to FB Pages).
   Scopes needed:
     - pages_show_list
     - pages_read_engagement
     - instagram_basic
     - instagram_manage_insights
     - business_management
3. User grants Pages access.
4. Meta returns a short-lived user access token.
5. We exchange for a long-lived user token (~60 days).
6. We list the user's Pages, then for each Page find linked IG Business account.
7. We get a Page access token, which we use to query the IG account.
   Page access tokens, when derived from a long-lived user token, do not expire.
   But they get invalidated if the user changes their Facebook password.
8. Store encrypted Page tokens per-account.
```

**Renewal:** Long-lived user tokens last ~60 days. We refresh at T-7 days via the `/oauth/access_token?grant_type=fb_exchange_token` endpoint.

### 3.3 Disconnection flow

User clicks "Disconnect": API revokes the token at the provider, deletes encrypted tokens from `accounts`, marks the account `status = 'disconnected'`. Historical data is preserved — only future syncs stop.

---

## 4. Encryption strategy

| Secret                       | Where                                               | How                                                                          |
|------------------------------|-----------------------------------------------------|------------------------------------------------------------------------------|
| User passwords               | Supabase Auth (bcrypt)                              | We never touch these.                                                        |
| Supabase service role key    | Railway env (API + worker only)                     | Set via Railway secrets. Never in code, never in web app env.                |
| Platform refresh tokens      | `accounts` table column                             | `pgp_sym_encrypt` with `ENCRYPTION_KEY` env var.                             |
| `ENCRYPTION_KEY`             | Railway env                                         | 32+ byte random key. Rotated annually (with re-encryption migration).        |
| Anthropic API key            | Railway env (API only)                              | Set via Railway secrets.                                                     |
| Supabase anon key            | Vercel env (web only) — public-safe                 | Public-by-design — RLS protects.                                             |
| OAuth client secrets         | Railway env (API only)                              | Never in web app, never in client code.                                      |

The web app receives only the Supabase URL + anon key. Both are safe-to-publish (Supabase designs them that way). Everything sensitive lives in the API/worker environment.

---

## 5. Rate limiting

| Vector                            | Limit                                | Why                                                                           |
|-----------------------------------|--------------------------------------|-------------------------------------------------------------------------------|
| Login attempts per IP             | 10 per 5 min                         | Brute-force protection                                                        |
| API requests per user             | 1000/min                             | Abuse protection                                                              |
| AI chat messages per user         | 100/day, 30/hour                     | Cost protection (Claude API)                                                  |
| Report generation                 | 10/day per org                       | PDF generation is expensive                                                   |
| External API calls per platform   | platform-specific (YT: 10k units/day)| We track usage and back off when nearing quota                                |

Implementation: Redis token bucket. FastAPI middleware checks before routing.

---

## 6. Session management

- Sessions live in cookies + Supabase. We don't have a separate session table.
- Sessions revocable from the Supabase admin panel (or programmatically).
- Logout: clear cookies + call Supabase `signOut`. Server invalidates the refresh token.
- "Log out everywhere": iterate Supabase's session list and revoke each.
- Idle timeout: none enforced beyond the access token expiry. Refresh tokens are valid for ~30 days of inactivity.

---

## 7. Threat model (high level — full doc in Phase 19)

| Threat                                          | Mitigation                                                                                  |
|-------------------------------------------------|---------------------------------------------------------------------------------------------|
| Stolen access token                             | Short TTL (1h). Refresh requires the (cookied) refresh token.                              |
| Stolen refresh token                            | HttpOnly cookie. Server-side only. Rotation on use (Supabase default).                     |
| Stolen platform refresh token (DB leak)         | Encrypted at rest with a key not stored in the DB.                                          |
| Cross-org data leak via API bug                 | RLS at DB layer is the failsafe.                                                            |
| XSS leading to cookie theft                     | HttpOnly cookies, strict CSP (Phase 17).                                                    |
| CSRF on state-changing actions                  | SameSite=Lax cookies + CSRF tokens for non-idempotent actions (Phase 3).                    |
| OAuth state replay                              | State is single-use, Redis-backed, 10-min TTL.                                              |
| Phishing for user OAuth                         | OAuth screens are on Google/Meta domains, not ours. Users trained to verify.                |
| Compromised dependency                          | Renovate bot + weekly security scans (Phase 17).                                            |
