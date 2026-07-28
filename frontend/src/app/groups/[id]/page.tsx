'use client';
import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getMessages, getGroup } from '@/lib/api';
import { getToken, isLoggedIn, getCurrentUser } from '@/lib/auth';
import { getSocket, disconnectSocket } from '@/lib/socket';
import { Message } from '@/types';
import { Socket } from 'socket.io-client';

/* ── helpers ─────────────────────────────────────────── */
const AVATAR_COLORS = [
  '#6366f1','#7c3aed','#db2777','#059669',
  '#d97706','#ef4444','#0284c7','#16a34a',
];
function avatarBg(name: string) {
  return AVATAR_COLORS[(name?.charCodeAt(0) ?? 0) % AVATAR_COLORS.length];
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
function fmtDateLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

/* group consecutive messages from same user */
type MsgGroup = { msgs: Message[]; dateKey: string };
function buildGroups(messages: Message[]): MsgGroup[] {
  const out: MsgGroup[] = [];
  let lastDate = '';
  let lastUid: number | undefined;

  for (const msg of messages) {
    const dateKey = new Date(msg.createdAt).toDateString();
    const isSystem = msg.type === 'SYSTEM';
    const sameSender = msg.user?.id === lastUid && !isSystem;
    const sameDate = dateKey === lastDate;

    if (sameDate && sameSender) {
      out[out.length - 1].msgs.push(msg);
    } else {
      out.push({ msgs: [msg], dateKey });
      lastDate = dateKey;
      lastUid = isSystem ? undefined : msg.user?.id;
    }
  }
  return out;
}

/* ── main component ───────────────────────────────────── */
export default function ChatPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const groupId = Number(params.id);

  const [content, setContent] = useState('');
  const [connected, setConnected] = useState(false);
  const [mounted, setMounted] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // mounted guard: localStorage only exists in the browser, not on the server.
  // Without this, server renders "no messages" and client renders "loading" → mismatch.
  useEffect(() => { setMounted(true); }, []);

  const currentUser = getCurrentUser();

  /* ── data fetching ── */
  const { data: group } = useQuery({
    queryKey: ['group', groupId],
    queryFn: async () => (await getGroup(groupId)).data,
    enabled: mounted && isLoggedIn(),
  });

  const { data: msgRes, isLoading } = useQuery({
    queryKey: ['messages', groupId],
    queryFn: async () => (await getMessages(groupId)).data,
    enabled: mounted && isLoggedIn(),
  });

  const messages: Message[] = msgRes?.data ?? [];
  const groups = buildGroups(messages);

  /* ── auto scroll ── */
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  /* ── WebSocket ── */
  useEffect(() => {
    if (!isLoggedIn()) { router.push('/auth'); return; }
    const token = getToken();
    if (!token) return;

    const socket = getSocket(token);
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('join-room', { groupId });
    });

    socket.on('new-message', (msg: Message) => {
      queryClient.setQueryData(['messages', groupId], (old: typeof msgRes) => {
        if (!old) return old;
        if (old.data.some((m: Message) => m.id === msg.id)) return old;
        return { ...old, data: [...old.data, msg] };
      });
    });

    socket.on('error', (e: { message: string }) => console.error('[WS]', e.message));
    socket.on('disconnect', () => setConnected(false));

    return () => {
      socket.off('connect');
      socket.off('new-message');
      socket.off('error');
      socket.off('disconnect');
      disconnectSocket();
    };
  }, [groupId, router, queryClient]);

  /* ── send ── */
  const handleSend = () => {
    const text = content.trim();
    if (!text || !socketRef.current || !connected) return;
    socketRef.current.emit('send-message', { groupId, content: text });
    setContent('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.focus();
    }
  };

  const isOwn = (msg: Message) =>
    !!msg.user?.id && currentUser?.id === msg.user.id;

  /* ── render ── */
  // Before hydration completes on the client, show skeleton so server
  // and client render the exact same HTML → no hydration mismatch error.
  if (!mounted) return <div style={{ height: '100vh' }}><SkeletonMessages /></div>;

  const shownDates = new Set<string>();

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: '#f1f5f9' }}>

      {/* ══ HEADER ══════════════════════════════════════ */}
      <header style={{
        background: 'white',
        borderBottom: '1px solid #e2e8f0',
        padding: '0 20px',
        height: 60,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexShrink: 0,
        zIndex: 10,
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
      }}>
        {/* Left: back + group info */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            onClick={() => router.push('/groups')}
            title="Back to groups"
            style={{
              width: 36, height: 36, borderRadius: 10,
              background: '#f8fafc', border: '1px solid #e2e8f0',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', color: '#64748b',
              flexShrink: 0,
            }}
            onMouseEnter={e => { e.currentTarget.style.background = '#f1f5f9'; e.currentTarget.style.color = '#0f172a'; }}
            onMouseLeave={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.color = '#64748b'; }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/>
            </svg>
          </button>

          <div style={{
            width: 38, height: 38, borderRadius: 11,
            background: avatarBg(group?.name ?? 'G'),
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'white', fontWeight: 800, fontSize: 15, flexShrink: 0,
          }}>
            {group?.name?.[0]?.toUpperCase() ?? '?'}
          </div>

          <div>
            <div style={{ fontWeight: 700, fontSize: 15, color: '#0f172a', lineHeight: 1 }}>
              {group?.name ?? '...'}
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
              {group?._count?.members ?? '—'} members
            </div>
          </div>
        </div>

        {/* Right: live badge */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 7,
          padding: '6px 12px', borderRadius: 99,
          background: connected ? '#ecfdf5' : '#f8fafc',
          border: `1px solid ${connected ? '#a7f3d0' : '#e2e8f0'}`,
          fontSize: 12, fontWeight: 600,
          color: connected ? '#059669' : '#94a3b8',
          transition: 'all 0.3s',
        }}>
          <span style={{
            width: 7, height: 7, borderRadius: '50%',
            background: connected ? '#10b981' : '#cbd5e1',
            ...(connected ? {
              boxShadow: '0 0 0 0 rgba(16,185,129,0.4)',
              animation: 'livePulse 2s infinite',
            } : {}),
          }} />
          <style>{`@keyframes livePulse{0%{box-shadow:0 0 0 0 rgba(16,185,129,0.5)}70%{box-shadow:0 0 0 6px rgba(16,185,129,0)}100%{box-shadow:0 0 0 0 rgba(16,185,129,0)}}`}</style>
          {connected ? 'Live' : 'Connecting...'}
        </div>
      </header>

      {/* ══ MESSAGES ════════════════════════════════════ */}
      <div style={{
        flex: 1, overflowY: 'auto',
        padding: '24px 16px',
        display: 'flex', flexDirection: 'column',
      }}>
        <div style={{ maxWidth: 760, width: '100%', margin: '0 auto', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
          {isLoading ? (
            <SkeletonMessages />
          ) : messages.length === 0 ? (
            <EmptyState />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
              {groups.map((grp, gi) => {
                const showDate = !shownDates.has(grp.dateKey);
                if (showDate) shownDates.add(grp.dateKey);
                const first = grp.msgs[0];

                if (first.type === 'SYSTEM') {
                  return (
                    <div key={`sys-${gi}`}>
                      {showDate && <DateDivider label={fmtDateLabel(first.createdAt)} />}
                      <SystemMessage msg={first} />
                    </div>
                  );
                }

                const own = isOwn(first);
                const name = first.user?.name ?? 'Unknown';
                const color = avatarBg(name);

                return (
                  <div key={`grp-${gi}`}>
                    {showDate && <DateDivider label={fmtDateLabel(first.createdAt)} />}
                    <MessageGroup
                      msgs={grp.msgs}
                      own={own}
                      senderName={name}
                      senderColor={color}
                      fmtTime={fmtTime}
                    />
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}
        </div>
      </div>

      {/* ══ INPUT ════════════════════════════════════════ */}
      <div style={{
        background: 'white',
        borderTop: '1px solid #e2e8f0',
        padding: '16px 20px 20px',
        flexShrink: 0,
      }}>
        <div style={{ maxWidth: 760, margin: '0 auto' }}>
          <div style={{
            display: 'flex', alignItems: 'flex-end', gap: 10,
            background: '#f8fafc',
            border: '1.5px solid #e2e8f0',
            borderRadius: 16, padding: '10px 10px 10px 16px',
            transition: 'border-color 0.15s, box-shadow 0.15s',
          }}
          onFocus={() => {}}
          >
            <textarea
              ref={textareaRef}
              value={content}
              onChange={e => {
                setContent(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = Math.min(e.target.scrollHeight, 140) + 'px';
              }}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              onFocus={e => {
                const parent = e.target.parentElement!;
                parent.style.borderColor = '#6366f1';
                parent.style.boxShadow = '0 0 0 3px rgba(99,102,241,0.1)';
                parent.style.background = 'white';
              }}
              onBlur={e => {
                const parent = e.target.parentElement!;
                parent.style.borderColor = '#e2e8f0';
                parent.style.boxShadow = 'none';
                parent.style.background = '#f8fafc';
              }}
              placeholder={connected ? 'Type a message…  (Enter to send, Shift+Enter for newline)' : 'Connecting to server...'}
              disabled={!connected}
              rows={1}
              style={{
                flex: 1, resize: 'none',
                fontSize: 14, color: '#0f172a',
                background: 'transparent', border: 'none', outline: 'none',
                lineHeight: 1.6,
                minHeight: 24, maxHeight: 140,
              }}
            />

            <button
              onClick={handleSend}
              disabled={!connected || !content.trim()}
              style={{
                width: 38, height: 38, borderRadius: 10,
                background: (!connected || !content.trim()) ? '#e0e7ff' : '#6366f1',
                border: 'none', cursor: (!connected || !content.trim()) ? 'default' : 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: (!connected || !content.trim()) ? '#a5b4fc' : 'white',
                flexShrink: 0,
                transition: 'background 0.15s, color 0.15s',
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
              </svg>
            </button>
          </div>

          <p style={{ textAlign: 'center', fontSize: 11, color: '#cbd5e1', marginTop: 8 }}>
            {connected
              ? 'Messages are delivered instantly via WebSocket — no page refresh needed'
              : 'Establishing WebSocket connection...'}
          </p>
        </div>
      </div>
    </div>
  );
}

/* ── sub-components ───────────────────────────────────── */

function DateDivider({ label }: { label: string }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12,
      margin: '24px 0 8px',
    }}>
      <div style={{ flex: 1, height: 1, background: '#e2e8f0' }} />
      <span style={{
        fontSize: 11, fontWeight: 600, color: '#94a3b8',
        background: '#f1f5f9', padding: '3px 10px', borderRadius: 99,
        flexShrink: 0,
      }}>
        {label}
      </span>
      <div style={{ flex: 1, height: 1, background: '#e2e8f0' }} />
    </div>
  );
}

function SystemMessage({ msg }: { msg: Message }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', margin: '12px 0' }}>
      <div style={{
        background: '#faf5ff',
        border: '1px solid #e9d5ff',
        borderRadius: 16, padding: '14px 18px',
        maxWidth: 540, width: '100%',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <span style={{ fontSize: 16 }}>🤖</span>
          <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#7c3aed' }}>
            AI Daily Summary
          </span>
          <span style={{ marginLeft: 'auto', fontSize: 11, color: '#c4b5fd' }}>
            {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
        <p style={{ fontSize: 13, lineHeight: 1.7, color: '#4c1d95' }}>{msg.content}</p>
      </div>
    </div>
  );
}

function MessageGroup({
  msgs, own, senderName, senderColor, fmtTime,
}: {
  msgs: Message[];
  own: boolean;
  senderName: string;
  senderColor: string;
  fmtTime: (s: string) => string;
}) {
  return (
    <div style={{
      display: 'flex',
      flexDirection: own ? 'row-reverse' : 'row',
      alignItems: 'flex-end',
      gap: 10,
      marginTop: 16,
    }}>
      {/* Avatar */}
      <div style={{
        width: 32, height: 32, borderRadius: '50%',
        background: senderColor,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: 'white', fontSize: 12, fontWeight: 700,
        flexShrink: 0, marginBottom: 0,
      }}>
        {senderName[0]?.toUpperCase()}
      </div>

      {/* Bubble column */}
      <div style={{
        display: 'flex', flexDirection: 'column',
        alignItems: own ? 'flex-end' : 'flex-start',
        gap: 3, maxWidth: 'min(420px, 72%)',
      }}>
        {/* Sender name (others only) */}
        {!own && (
          <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b', paddingLeft: 4 }}>
            {senderName}
          </span>
        )}

        {msgs.map((msg, i) => {
          const isLast = i === msgs.length - 1;
          return (
            <div key={msg.id} style={{
              display: 'flex',
              flexDirection: own ? 'row-reverse' : 'row',
              alignItems: 'flex-end',
              gap: 6,
            }}>
              {/* Timestamp — only on last bubble */}
              {isLast && (
                <span style={{
                  fontSize: 10, color: '#cbd5e1',
                  whiteSpace: 'nowrap', flexShrink: 0,
                  marginBottom: 3,
                }}>
                  {fmtTime(msg.createdAt)}
                </span>
              )}

              <div
                className="msg-bubble"
                style={{
                  padding: '9px 14px',
                  borderRadius: own
                    ? (i === 0 ? '18px 18px 4px 18px' : i === msgs.length - 1 ? '18px 4px 18px 18px' : '18px 4px 4px 18px')
                    : (i === 0 ? '18px 18px 18px 4px' : i === msgs.length - 1 ? '4px 18px 18px 18px' : '4px 18px 18px 4px'),
                  background: own ? '#6366f1' : 'white',
                  color: own ? 'white' : '#0f172a',
                  fontSize: 14, lineHeight: 1.55,
                  boxShadow: own
                    ? '0 2px 8px rgba(99,102,241,0.25)'
                    : '0 1px 3px rgba(0,0,0,0.06)',
                  border: own ? 'none' : '1px solid #f1f5f9',
                  wordBreak: 'break-word',
                }}
              >
                {msg.content}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SkeletonMessages() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, padding: '12px 0' }}>
      {[0,1,2,3,4].map(i => {
        const own = i % 3 === 2;
        const w = 120 + (i * 37) % 150;
        return (
          <div key={i} style={{
            display: 'flex',
            flexDirection: own ? 'row-reverse' : 'row',
            alignItems: 'flex-end', gap: 10,
          }}>
            <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#e2e8f0', flexShrink: 0 }} />
            <div style={{
              width: w, height: 38, borderRadius: 12,
              background: '#e2e8f0',
              animation: 'skeletonPulse 1.5s ease-in-out infinite',
              animationDelay: `${i * 0.1}s`,
            }} />
            <style>{`@keyframes skeletonPulse{0%,100%{opacity:1}50%{opacity:.5}}`}</style>
          </div>
        );
      })}
    </div>
  );
}

function EmptyState() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      flex: 1, padding: '60px 0', textAlign: 'center',
    }}>
      <div style={{
        width: 64, height: 64, borderRadius: 20,
        background: '#ede9fe',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        marginBottom: 16,
      }}>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="#7c3aed">
          <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
        </svg>
      </div>
      <h3 style={{ fontWeight: 700, fontSize: 16, color: '#0f172a', marginBottom: 6 }}>
        No messages yet
      </h3>
      <p style={{ color: '#94a3b8', fontSize: 14 }}>
        Be the first to say something in this group!
      </p>
    </div>
  );
}
