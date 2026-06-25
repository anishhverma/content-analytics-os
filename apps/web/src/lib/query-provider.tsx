"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { useState, type ReactNode } from "react";

/**
 * Wraps the app in a React Query client.
 *
 * Defaults chosen for an analytics dashboard:
 *   - 60s staleTime: metrics don't change second-to-second; this cuts refetches.
 *   - 5min gcTime: keep data around so route navigations are instant.
 *   - retry: 1 — analytics endpoints can be flaky; one quick retry helps,
 *     but more than that just delays surfacing real errors.
 *   - refetchOnWindowFocus: false — users tabbing back shouldn't trigger a
 *     thundering herd against our YT/IG quota.
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            gcTime: 5 * 60 * 1000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
          mutations: {
            retry: 0,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={client}>
      {children}
      {process.env.NODE_ENV === "development" && (
        <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-right" />
      )}
    </QueryClientProvider>
  );
}
