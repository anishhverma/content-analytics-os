"use client";

import { createBrowserClient } from "@supabase/ssr";

import { env } from "@/lib/env";

/**
 * Supabase client for use in Client Components.
 *
 * Only reads the anon key, which is intentionally public — Row-Level Security
 * policies on the Postgres side enforce real authorization. The anon key on
 * its own can't escalate.
 *
 * Phase 1: returns null if Supabase isn't configured yet, so the app boots.
 * Phase 3: we'll make this strict and throw on missing config.
 */
export function createClient() {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        "[supabase] Browser client requested but NEXT_PUBLIC_SUPABASE_URL / " +
          "NEXT_PUBLIC_SUPABASE_ANON_KEY are not set. Returning null. " +
          "This is expected in Phase 1.",
      );
    }
    return null;
  }

  return createBrowserClient(url, key);
}
