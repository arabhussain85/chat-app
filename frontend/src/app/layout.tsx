// layout.tsx — root layout, wraps every single page
//
// Server Component (no 'use client') — runs on the server.
// Providers is imported here so React Query is available everywhere.
//
// HOW TO UPDATE:
//   - Add a global nav bar here (it appears on every page)
//   - Add more providers (e.g., theme provider, auth context) inside <Providers>

import type { Metadata } from 'next';
import './globals.css';
import Providers from './providers';

export const metadata: Metadata = {
  title: 'ChatApp',
  description: 'Group chat application',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {/* Providers wraps everything so any page can use React Query hooks */}
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
