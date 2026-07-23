'use client';
// groups/[id]/page.tsx — the actual chat screen
//
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// PHASE 2 — POLLING
// WHERE IT IS: the setInterval block inside useEffect (line ~60)
//
// HOW POLLING WORKS:
//   setInterval(fn, 10000) = call fn every 10 seconds
//   fn = fetchMessages() = GET /groups/:id/messages
//   The backend returns ALL messages each time
//   Frontend replaces the list with the fresh data
//
// WHAT CHANGES IN PHASE 3 (WebSocket):
//   - Remove setInterval entirely
//   - Connect to Socket.IO
//   - Server PUSHES new messages instead of us pulling
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

import { useEffect, useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getMessages, sendMessage, getGroup } from '@/lib/api';
import { isLoggedIn, getCurrentUser } from '@/lib/auth';
import { Message, Group } from '@/types';

export default function ChatPage() {
  const params = useParams();
  const router = useRouter();
  const groupId = Number(params.id);

  const [messages, setMessages] = useState<Message[]>([]);
  const [group, setGroup] = useState<Group | null>(null);
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);
  const [lastFetch, setLastFetch] = useState<Date | null>(null);
  const [countdown, setCountdown] = useState(10);      // visual countdown timer

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const countdownRef = useRef<NodeJS.Timeout | null>(null);

  // Get current logged-in user so we can show OWN messages on the right
  const currentUser = getCurrentUser();

  useEffect(() => {
    if (!isLoggedIn()) { router.push('/auth'); return; }
    fetchGroup();
    fetchMessages();

    // ╔══════════════════════════════════════════════════╗
    // ║  PHASE 2 — POLLING — THIS IS THE KEY ADDITION   ║
    // ║                                                  ║
    // ║  setInterval runs fetchMessages every 10s        ║
    // ║  No backend changes needed — pure frontend fix   ║
    // ╚══════════════════════════════════════════════════╝
    intervalRef.current = setInterval(() => {
      fetchMessages();
      setCountdown(10); // reset countdown display
    }, 10000);

    // Visual countdown (updates every second to show 10, 9, 8...)
    countdownRef.current = setInterval(() => {
      setCountdown(prev => prev <= 1 ? 10 : prev - 1);
    }, 1000);

    // Cleanup: stop both timers when user leaves the page
    // Without cleanup → memory leak (timers keep running in background)
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, [groupId]);

  // Auto-scroll to newest message whenever messages array changes
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const fetchGroup = async () => {
    try {
      const res = await getGroup(groupId);
      setGroup(res.data);
    } catch {
      router.push('/groups');
    }
  };

  const fetchMessages = async () => {
    try {
      const res = await getMessages(groupId);   // GET /groups/:id/messages?page=1&limit=50
      setMessages(res.data.data);               // data.data because response is { data: [], meta: {} }
      setLastFetch(new Date());
    } catch (err) {
      console.error('Polling fetch failed:', err);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || sending) return;
    setSending(true);
    try {
      await sendMessage(groupId, content.trim());  // POST /groups/:id/messages
      setContent('');
      setCountdown(10);
      await fetchMessages(); // don't wait 10s — fetch right away after sending
    } finally {
      setSending(false);
    }
  };

  // Checks if this message was sent by the logged-in user
  const isOwnMessage = (msg: Message) =>
    msg.user?.id !== undefined && currentUser?.id === msg.user.id;

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col">

      {/* ── HEADER ─────────────────────────────────────── */}
      <div className="bg-gray-900 border-b border-gray-800 px-4 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push('/groups')}
            className="text-gray-400 hover:text-white transition text-sm"
          >
            ← Back
          </button>
          <div className="w-8 h-8 bg-blue-600/20 rounded-full flex items-center justify-center text-blue-400 font-bold text-sm">
            {group?.name?.[0]?.toUpperCase() ?? '?'}
          </div>
          <div>
            <h1 className="text-white font-semibold text-sm leading-none">{group?.name}</h1>
          </div>
        </div>

        {/* ── POLLING INDICATOR ──────────────────────────
            This is the visual proof that Phase 2 is working.
            It shows the countdown to the next automatic fetch.
            In Phase 3, this will be replaced by "🟢 Connected"  */}
        <div className="flex items-center gap-2">
          <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg px-3 py-1.5 text-right">
            <p className="text-yellow-400 text-xs font-medium">Polling Mode</p>
            <p className="text-yellow-300/70 text-xs">
              {lastFetch
                ? `Next fetch in ${countdown}s`
                : 'Loading...'}
            </p>
          </div>
        </div>
      </div>

      {/* ── MESSAGES ───────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.length === 0 && (
          <div className="text-center text-gray-600 text-sm pt-8">
            No messages yet. Say hello!
          </div>
        )}

        {messages.map(msg => {
          if (msg.type === 'SYSTEM') {
            // AI summary — shown as a special centered card
            return (
              <div key={msg.id} className="flex justify-center">
                <div className="bg-blue-950/50 border border-blue-800/50 rounded-xl p-4 max-w-lg w-full">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-lg">🤖</span>
                    <span className="text-blue-400 text-xs font-semibold uppercase tracking-wide">
                      AI Daily Summary
                    </span>
                    <span className="text-blue-600 text-xs ml-auto">
                      {new Date(msg.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-gray-300 text-sm whitespace-pre-wrap leading-relaxed">
                    {msg.content}
                  </p>
                </div>
              </div>
            );
          }

          const own = isOwnMessage(msg);
          return (
            <div key={msg.id} className={`flex ${own ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-xs lg:max-w-md ${own ? 'items-end' : 'items-start'} flex flex-col`}>
                {/* Sender name — only show for other people's messages */}
                {!own && (
                  <span className="text-gray-500 text-xs mb-1 ml-1">{msg.user?.name}</span>
                )}
                {/* Message bubble */}
                <div className={`rounded-2xl px-4 py-2.5 ${
                  own
                    ? 'bg-blue-600 text-white rounded-br-sm'       // YOUR message → blue, right side
                    : 'bg-gray-800 text-gray-100 rounded-bl-sm'    // OTHER message → gray, left side
                }`}>
                  <p className="text-sm leading-relaxed">{msg.content}</p>
                </div>
                {/* Timestamp */}
                <span className="text-gray-600 text-xs mt-1 mx-1">
                  {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>
          );
        })}

        {/* Invisible element at the bottom — we scroll to this */}
        <div ref={messagesEndRef} />
      </div>

      {/* ── INPUT BAR ──────────────────────────────────── */}
      <form
        onSubmit={handleSend}
        className="bg-gray-900 border-t border-gray-800 px-4 py-3 flex gap-3 shrink-0"
      >
        <input
          value={content}
          onChange={e => setContent(e.target.value)}
          placeholder="Type a message..."
          className="flex-1 bg-gray-800 border border-gray-700 text-white placeholder-gray-500 px-4 py-2.5 rounded-xl focus:outline-none focus:border-blue-500 text-sm transition"
          disabled={sending}
          onKeyDown={e => {
            // Send on Enter (but not Shift+Enter)
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend(e as unknown as React.FormEvent);
            }
          }}
        />
        <button
          type="submit"
          disabled={sending || !content.trim()}
          className="bg-blue-600 hover:bg-blue-500 text-white px-5 py-2.5 rounded-xl text-sm font-medium disabled:opacity-40 transition"
        >
          {sending ? (
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin block" />
          ) : 'Send'}
        </button>
      </form>
    </div>
  );
}
