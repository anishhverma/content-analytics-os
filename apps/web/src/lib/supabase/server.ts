import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";

import { env } from "@/lib/env";

/**
 * Supabase client for use in Server Components, Server Actions, and Route Handlers.
 *
 * Reads/writes the session cookie via `next/headers` so SSR pages see the
 * authenticated user. The `set` and `remove` helpers can no-op in some
 * read-only server contexts (e.g. some Server Components that only read);
 * `@supabase/ssr` handles that gracefully — the try/catch below silences the
 * harmless "cookies() can only be called in a Server Component" error that
 * Next throws when we try to mutate from a context that doesn't allow it.
 *
 * Phase 1: returns null if not configured. Phase 3: will require it.
 */
export async function createClient() {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }: { name: string; value: string; options: CookieOptions }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component — safe to ignore, middleware will
          // refresh the session on the next request.
        }
      },
    },
  });
}
