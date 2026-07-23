'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { login, register } from '@/lib/api';
import { saveToken, saveUser } from '@/lib/auth';

export default function AuthPage() {
  const router = useRouter();
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', email: '', password: '' });

  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = isLogin
        ? await login({ email: form.email, password: form.password })
        : await register(form);
      saveToken(res.data.token);
      saveUser(res.data.user);
      router.push('/groups');
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string | string[] } } };
      const msg = e.response?.data?.message;
      setError(Array.isArray(msg) ? msg[0] : (msg ?? 'Something went wrong'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', background: '#f1f5f9' }}>

      {/* ── LEFT BRAND PANEL ── */}
      <div style={{
        width: 460,
        flexShrink: 0,
        background: 'linear-gradient(150deg, #4f46e5 0%, #6366f1 40%, #818cf8 100%)',
        display: 'none',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '48px',
      }} className="lg-panel">
        <style>{`@media (min-width:1024px){.lg-panel{display:flex!important}}`}</style>

        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 40, height: 40, borderRadius: 12,
            background: 'rgba(255,255,255,0.2)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="white">
              <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
            </svg>
          </div>
          <span style={{ color: 'white', fontWeight: 700, fontSize: 18 }}>ChatApp</span>
        </div>

        {/* Middle content */}
        <div>
          <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 20 }}>
            Real-time collaboration
          </p>
          <h2 style={{ color: 'white', fontSize: 36, fontWeight: 800, lineHeight: 1.2, marginBottom: 16 }}>
            Connect with your<br />team instantly
          </h2>
          <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 16, lineHeight: 1.7 }}>
            Group chats powered by WebSockets — messages appear the moment they are sent, no refresh needed.
          </p>

          {/* Features */}
          <div style={{ marginTop: 36, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[
              { icon: '⚡', label: 'Instant delivery via WebSocket' },
              { icon: '🔐', label: 'Secure JWT authentication' },
              { icon: '🤖', label: 'AI-powered daily summaries' },
              { icon: '👥', label: 'Multiple group channels' },
            ].map(f => (
              <div key={f.label} style={{
                display: 'flex', alignItems: 'center', gap: 14,
                background: 'rgba(255,255,255,0.1)',
                borderRadius: 12, padding: '12px 16px',
              }}>
                <span style={{ fontSize: 18 }}>{f.icon}</span>
                <span style={{ color: 'rgba(255,255,255,0.85)', fontSize: 14 }}>{f.label}</span>
              </div>
            ))}
          </div>
        </div>

        <p style={{ color: 'rgba(255,255,255,0.35)', fontSize: 13 }}>
          Qodeon Labs Internship Project · 2026
        </p>
      </div>

      {/* ── RIGHT FORM PANEL ── */}
      <div style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 24px',
      }}>
        <div style={{ width: '100%', maxWidth: 420 }}>

          {/* Mobile-only logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 36 }} className="mobile-logo">
            <style>{`@media (min-width:1024px){.mobile-logo{display:none!important}}`}</style>
            <div style={{
              width: 36, height: 36, borderRadius: 10,
              background: '#6366f1',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="white">
                <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
              </svg>
            </div>
            <span style={{ fontWeight: 700, fontSize: 18, color: '#0f172a' }}>ChatApp</span>
          </div>

          {/* Card */}
          <div style={{
            background: 'white',
            borderRadius: 20,
            padding: 36,
            boxShadow: '0 1px 3px rgba(0,0,0,0.06), 0 4px 16px rgba(0,0,0,0.06)',
          }}>
            <h1 style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', marginBottom: 6 }}>
              {isLogin ? 'Welcome back 👋' : 'Create account'}
            </h1>
            <p style={{ color: '#64748b', fontSize: 14, marginBottom: 28 }}>
              {isLogin ? 'Sign in to continue to ChatApp' : 'Join ChatApp in seconds'}
            </p>

            {error && (
              <div style={{
                display: 'flex', alignItems: 'flex-start', gap: 10,
                background: '#fff1f2', border: '1px solid #fecdd3',
                borderRadius: 12, padding: '12px 14px',
                color: '#be123c', fontSize: 13,
                marginBottom: 20,
              }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0, marginTop: 1 }}>
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>
                </svg>
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {!isLogin && (
                <Field label="Full name">
                  <input
                    type="text"
                    placeholder="Your name"
                    value={form.name}
                    onChange={set('name')}
                    required
                    style={inputStyle}
                    onFocus={e => { e.target.style.borderColor = '#6366f1'; e.target.style.boxShadow = '0 0 0 3px rgba(99,102,241,0.12)'; }}
                    onBlur={e => { e.target.style.borderColor = '#e2e8f0'; e.target.style.boxShadow = 'none'; }}
                  />
                </Field>
              )}

              <Field label="Email address">
                <input
                  type="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={set('email')}
                  required
                  style={inputStyle}
                  onFocus={e => { e.target.style.borderColor = '#6366f1'; e.target.style.boxShadow = '0 0 0 3px rgba(99,102,241,0.12)'; }}
                  onBlur={e => { e.target.style.borderColor = '#e2e8f0'; e.target.style.boxShadow = 'none'; }}
                />
              </Field>

              <Field label="Password">
                <input
                  type="password"
                  placeholder={isLogin ? 'Enter your password' : 'Minimum 8 characters'}
                  value={form.password}
                  onChange={set('password')}
                  required
                  style={inputStyle}
                  onFocus={e => { e.target.style.borderColor = '#6366f1'; e.target.style.boxShadow = '0 0 0 3px rgba(99,102,241,0.12)'; }}
                  onBlur={e => { e.target.style.borderColor = '#e2e8f0'; e.target.style.boxShadow = 'none'; }}
                />
              </Field>

              <button
                type="submit"
                disabled={loading}
                style={{
                  width: '100%',
                  padding: '13px',
                  background: loading ? '#a5b4fc' : '#6366f1',
                  color: 'white',
                  border: 'none',
                  borderRadius: 12,
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: loading ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  marginTop: 4,
                }}
              >
                {loading && (
                  <svg style={{ animation: 'spin 1s linear infinite' }} width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
                    <circle opacity="0.25" cx="12" cy="12" r="10" stroke="white" strokeWidth="4"/>
                    <path opacity="0.75" fill="white" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                )}
                {loading ? 'Please wait...' : isLogin ? 'Sign in' : 'Create account'}
              </button>
            </form>

            <p style={{ textAlign: 'center', fontSize: 14, color: '#64748b', marginTop: 24 }}>
              {isLogin ? "Don't have an account? " : 'Already have an account? '}
              <button
                onClick={() => { setIsLogin(!isLogin); setError(''); }}
                style={{ color: '#6366f1', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer', fontSize: 14 }}
              >
                {isLogin ? 'Register' : 'Sign in'}
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6 }}>
        {label}
      </label>
      {children}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '11px 14px',
  border: '1.5px solid #e2e8f0',
  borderRadius: 10,
  fontSize: 14,
  color: '#0f172a',
  background: '#f8fafc',
  outline: 'none',
  transition: 'border-color 0.15s, box-shadow 0.15s',
};
