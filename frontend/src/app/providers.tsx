'use client';
// providers.tsx — wraps the app with React Query's context
//
// WHY A SEPARATE FILE?
//   layout.tsx is a Server Component (no 'use client').
//   QueryClientProvider needs 'use client' because it uses React context.
//   Solution: make a thin client wrapper, import it in layout.tsx.
//
// WHAT IS QueryClient?
//   It's the brain of React Query. It stores the cache (all fetched data),
//   tracks which queries are stale, and coordinates background refetches.
//   One instance shared across the whole app.
//
// HOW TO UPDATE:
//   - Change default cache time: staleTime controls how long data is "fresh"
//   - staleTime: 0        = every time you look at data, it might be stale → refetch
//   - staleTime: 30_000   = data is fresh for 30s, no refetch in that window
//   - For chat messages we keep staleTime: 0 (always show latest)

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

export default function Providers({ children }: { children: React.ReactNode }) {
  // useState so each browser tab gets its OWN QueryClient (not shared between tabs)
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 0,          // data is immediately stale → always re-check
            retry: 1,              // if a request fails, retry once before showing error
            refetchOnWindowFocus: false, // don't auto-refetch when user switches tabs
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
}
