import { Activity, Boxes, Database, Sparkles } from "lucide-react";

import { env } from "@/lib/env";

/**
 * Phase 1 landing page.
 *
 * This is intentionally minimal — its job is twofold:
 *   1. Prove the Next.js app boots, renders, and applies the design system.
 *   2. Show live status of the FastAPI backend so the user can confirm the
 *      whole docker-compose stack is wired up correctly.
 *
 * Real dashboard pages (Home, Video Analytics, Comparison, etc.) arrive in
 * Phase 7 once auth and data are in place.
 */
export default async function HomePage() {
  const apiStatus = await fetchApiStatus();

  return (
    <main className="container mx-auto flex min-h-screen flex-col px-6 py-16">
      <header className="mb-16 max-w-3xl">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
          <Sparkles className="h-3 w-3" />
          Phase 1 · Foundation
        </div>
        <h1 className="mb-4 text-4xl font-semibold tracking-tight md:text-5xl">
          Content Analytics OS
        </h1>
        <p className="text-lg leading-relaxed text-muted-foreground">
          Unified analytics for YouTube, Instagram, and every platform you grow
          into. Cross-platform comparison, AI-assisted insights, and a single
          source of truth — built brand-aware from day one.
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        <StatusCard
          icon={<Activity className="h-5 w-5" />}
          label="API"
          value={apiStatus.label}
          tone={apiStatus.ok ? "ok" : "warn"}
          detail={apiStatus.detail}
        />
        <StatusCard
          icon={<Database className="h-5 w-5" />}
          label="Database"
          value={apiStatus.dbOk === null ? "Not checked" : apiStatus.dbOk ? "Connected" : "Down"}
          tone={apiStatus.dbOk === null ? "neutral" : apiStatus.dbOk ? "ok" : "warn"}
          detail={apiStatus.dbOk === null ? "Probe pending" : "PostgreSQL via Supabase"}
        />
        <StatusCard
          icon={<Boxes className="h-5 w-5" />}
          label="Redis"
          value={apiStatus.redisOk === null ? "Not checked" : apiStatus.redisOk ? "Connected" : "Down"}
          tone={apiStatus.redisOk === null ? "neutral" : apiStatus.redisOk ? "ok" : "warn"}
          detail={apiStatus.redisOk === null ? "Probe pending" : "Cache + Celery broker"}
        />
      </section>

      <section className="mt-16 max-w-3xl text-sm text-muted-foreground">
        <h2 className="mb-3 text-base font-medium text-foreground">What works right now</h2>
        <p className="leading-relaxed">
          You're seeing the foundation — Next.js app, FastAPI service, Postgres, Redis,
          and a Celery worker all wired into docker-compose with health checks. No
          analytics yet, no auth, no platform connectors — those land in Phases 2–6.
          The skeleton is here so each subsequent phase plugs in cleanly without
          re-architecting.
        </p>
      </section>
    </main>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

type ApiStatus = {
  ok: boolean;
  label: string;
  detail: string;
  dbOk: boolean | null;
  redisOk: boolean | null;
};

async function fetchApiStatus(): Promise<ApiStatus> {
  // Server-side fetch goes through Docker's internal network, so we hit the
  // service name directly when running in compose. When running outside
  // compose (rare), NEXT_PUBLIC_API_URL is the fallback.
  const apiBase =
    process.env.INTERNAL_API_URL ??
    env.NEXT_PUBLIC_API_URL ??
    "http://localhost:8000";

  try {
    const res = await fetch(`${apiBase}/api/v1/health/ready`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) {
      return {
        ok: false,
        label: `HTTP ${res.status}`,
        detail: `${apiBase}/api/v1/health/ready`,
        dbOk: null,
        redisOk: null,
      };
    }
    const body = (await res.json()) as {
      status: string;
      checks?: { database?: string; redis?: string };
    };
    return {
      ok: body.status === "ok",
      label: body.status === "ok" ? "Connected" : "Degraded",
      detail: "FastAPI · /api/v1/health/ready",
      dbOk: body.checks?.database ? body.checks.database === "ok" : null,
      redisOk: body.checks?.redis ? body.checks.redis === "ok" : null,
    };
  } catch (err) {
    return {
      ok: false,
      label: "Unreachable",
      detail: err instanceof Error ? err.message : "Unknown error",
      dbOk: null,
      redisOk: null,
    };
  }
}

function StatusCard({
  icon,
  label,
  value,
  tone,
  detail,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone: "ok" | "warn" | "neutral";
  detail: string;
}) {
  const toneClasses = {
    ok: "text-emerald-500",
    warn: "text-amber-500",
    neutral: "text-muted-foreground",
  }[tone];

  const dotClasses = {
    ok: "bg-emerald-500",
    warn: "bg-amber-500",
    neutral: "bg-muted-foreground/40",
  }[tone];

  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2 text-muted-foreground">
          {icon}
          <span className="text-sm font-medium">{label}</span>
        </div>
        <span className={`h-2 w-2 rounded-full ${dotClasses}`} />
      </div>
      <div className={`text-xl font-semibold ${toneClasses}`}>{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{detail}</div>
    </div>
  );
}
