import { z } from "zod";

/**
 * Centralized, validated environment variables.
 *
 * Rules:
 *   - Anything the browser needs MUST be prefixed `NEXT_PUBLIC_`.
 *   - Server-only secrets MUST NOT have that prefix.
 *   - We validate at module load time so a missing required var blows up the
 *     server start cleanly, with a useful message — not three pages down a
 *     stack trace at request time.
 *
 * Phase note: Supabase keys are marked optional for Phase 1 so the app can
 * boot without them. We'll tighten this in Phase 3.
 */

const clientSchema = z.object({
  NEXT_PUBLIC_API_URL: z.string().url().default("http://localhost:8000"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional().or(z.literal("")),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional().or(z.literal("")),
  NEXT_PUBLIC_SENTRY_DSN: z.string().optional().or(z.literal("")),
});

// Note: process.env access must be statically analyzable for Next.js to inline
// NEXT_PUBLIC_* vars into the client bundle. So we list them explicitly here
// rather than iterating dynamically.
const parsed = clientSchema.safeParse({
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
});

if (!parsed.success) {
  console.error(
    "❌ Invalid environment variables:",
    parsed.error.flatten().fieldErrors,
  );
  throw new Error("Invalid environment variables. See logs above.");
}

export const env = parsed.data;
export type Env = z.infer<typeof clientSchema>;
