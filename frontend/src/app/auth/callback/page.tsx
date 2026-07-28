'use client';
// ═══════════════════════════════════════════════════════════════════
// /auth/callback — OAuth landing page
//
// ─── WHAT HAPPENS HERE ──────────────────────────────────────────────
//  After Google OAuth succeeds, the backend redirects the browser to:
//    http://localhost:3001/auth/callback?token=JWT&user={...}
//
//  This page:
//   1. Reads the token + user from the URL query params
//   2. Saves them to localStorage (same as a normal login)
//   3. Redirects to /groups
//
//  If anything is missing (e.g. user came here directly), redirect to /auth.
// ═══════════════════════════════════════════════════════════════════

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { saveToken, saveUser } from '@/lib/auth';

export default function AuthCallbackPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const token = searchParams.get('token');
    const userJson = searchParams.get('user');

    if (!token || !userJson) {
      // No credentials in URL — go back to login
      router.replace('/auth');
      return;
    }

    try {
      const user = JSON.parse(decodeURIComponent(userJson));
      saveToken(token);
      saveUser(user);
      router.replace('/groups');
    } catch {
      // Malformed user JSON
      router.replace('/auth');
    }
  }, [router, searchParams]);

  // Show a brief loading screen while the effect runs
  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#f1f5f9',
      gap: 16,
    }}>
      {/* Spinner */}
      <div style={{
        width: 44,
        height: 44,
        border: '3px solid #e2e8f0',
        borderTop: '3px solid #6366f1',
        borderRadius: '50%',
        animation: 'spin 0.8s linear infinite',
      }} />
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      <p style={{ color: '#64748b', fontSize: 15, fontWeight: 500 }}>
        Signing you in…
      </p>
    </div>
  );
}
