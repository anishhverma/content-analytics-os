import { env } from "@/lib/env";
import { createClient as createBrowserClient } from "@/lib/supabase/client";

/**
 * Lightweight API client for the FastAPI backend.
 *
 * Why not a heavier client like axios or ky?
 *   - We get OpenAPI-generated types from `npm run types:generate` (Phase 1
 *     scaffolds the script; Phase 2 starts using the types in earnest).
 *   - `fetch` is native, edge-runtime-friendly, and easy to wrap.
 *
 * What this gives us:
 *   - Automatic Supabase JWT injection on the client side (server side will
 *     pass the token explicitly — see `apiServerFetch` below).
 *   - Typed JSON parsing.
 *   - A consistent error shape (`ApiError`) so React Query's onError handlers
 *     can be DRY.
 */

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly statusText: string,
    public readonly body: unknown,
    public readonly path: string,
  ) {
    super(`API ${status} ${statusText} @ ${path}`);
    this.name = "ApiError";
  }
}

type FetchOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  /** Pass a JWT explicitly. If omitted on the client, we pull from Supabase. */
  token?: string;
  /** Bypass auth entirely (e.g. for /health). */
  anonymous?: boolean;
};

async function getBrowserToken(): Promise<string | null> {
  const supabase = createBrowserClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: FetchOptions = {},
): Promise<T> {
  const { body, token, anonymous, headers, ...rest } = options;

  const finalHeaders = new Headers(headers);
  finalHeaders.set("Accept", "application/json");
  if (body !== undefined && !finalHeaders.has("Content-Type")) {
    finalHeaders.set("Content-Type", "application/json");
  }

  if (!anonymous) {
    const bearer = token ?? (typeof window !== "undefined" ? await getBrowserToken() : null);
    if (bearer) {
      finalHeaders.set("Authorization", `Bearer ${bearer}`);
    }
  }

  const url = path.startsWith("http") ? path : `${env.NEXT_PUBLIC_API_URL}${path}`;

  const res = await fetch(url, {
    ...rest,
    headers: finalHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    let errBody: unknown = null;
    try {
      errBody = await res.json();
    } catch {
      try {
        errBody = await res.text();
      } catch {
        /* swallow */
      }
    }
    throw new ApiError(res.status, res.statusText, errBody, path);
  }

  // 204 No Content
  if (res.status === 204) return undefined as T;

  return (await res.json()) as T;
}
