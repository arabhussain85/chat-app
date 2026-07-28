'use client';
// groups/[id]/page.tsx — the chat screen
//
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// PHASE 2 — POLLING WITH REACT QUERY
//
// BEFORE (manual approach — Phase 1 style):
//   const intervalRef = useRef(null)
//   useEffect(() => {
//     intervalRef.current = setInterval(fetchMessages, 10000)
//     return () => clearInterval(intervalRef.current)    // cleanup
//   }, [])
//
// AFTER (React Query):
//   useQuery({ queryKey: [...], queryFn: ..., refetchInterval: 10000 })
//   That ONE option replaces ALL of the above.
//
// WHY REACT QUERY IS BETTER:
//   1. No manual setInterval / clearInterval / useRef — less code to break
//   2. Built-in isFetching flag → show a subtle spinner when polling fires
//   3. Built-in dataUpdatedAt → shows "last updated" timestamp for free
//   4. Caching → open a group, go back, return → data shows INSTANTLY from cache
//   5. If the request fails, React Query retries automatically
//   6. invalidateQueries after sending → list refreshes immediately without waiting 10s
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getMessages, sendMessage, getGroup } from '@/lib/api';
import { isLoggedIn, getCurrentUser } from '@/lib/auth';
import { Message } from '@/types';

export default function ChatPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const groupId = Number(params.id);

  const [content, setContent] = useState('');
  const [mounted, setMounted] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const currentUser = getCurrentUser();

  // Wait until we're in the browser before enabling queries —
  // localStorage doesn't exist on the server so isLoggedIn() returns false there.
  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (mounted && !isLoggedIn()) router.push('/auth');
  }, [mounted]);

  // Auto-scroll whenever messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  });

  // ─── useQuery: fetch group info ──────────────────────────────────────────
  const { data: group } = useQuery({
    queryKey: ['group', groupId],
    queryFn: async () => {
      const res = await getGroup(groupId);
      return res.data;
    },
    enabled: mounted && isLoggedIn(),
  });

  // ─── useQuery: fetch messages WITH POLLING ───────────────────────────────
  // refetchInterval: 10000  ← THIS IS THE ENTIRE PHASE 2 POLLING LOGIC
  //
  // React Query will call queryFn every 10 seconds automatically.
  // It also calls it immediately on mount (first load).
  // isFetching = true whenever a refetch is in flight (including background polls)
  // isLoading = true only on the very first fetch (no cached data yet)
  // dataUpdatedAt = timestamp of the last successful fetch
  const {
    data: messagesResponse,
    isFetching,       // true while any fetch (including background poll) is in progress
    dataUpdatedAt,    // unix timestamp of last successful fetch
  } = useQuery({
    queryKey: ['messages', groupId],
    queryFn: async () => {
      const res = await getMessages(groupId);
      return res.data; // { data: Message[], meta: {...} }
    },
    refetchInterval: 10000,   // ← POLLING: re-run queryFn every 10 seconds
    enabled: mounted && isLoggedIn(),
  });

  const messages: Message[] = messagesResponse?.data ?? [];

  // ─── useMutation: send a message ────────────────────────────────────────
  // After a successful send:
  //   invalidateQueries → marks ['messages', groupId] cache as stale
  //   React Query immediately refetches → message appears without waiting 10s
  const sendMutation = useMutation({
    mutationFn: (text: string) => sendMessage(groupId, text),
    onSuccess: () => {
      // Tell React Query: "messages cache is stale, refetch now"
      queryClient.invalidateQueries({ queryKey: ['messages', groupId] });
      setContent('');
    },
  });

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || sendMutation.isPending) return;
    sendMutation.mutate(content.trim());
  };

  const isOwnMessage = (msg: Message) =>
    msg.user?.id !== undefined && currentUser?.id === msg.user.id;

  // Format the "last updated" time from dataUpdatedAt (unix ms timestamp)
  const lastUpdated = dataUpdatedAt
    ? new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : null;

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col">

      {/* ── HEADER ──────────────────────────────────────────────── */}
      <div className="bg-gray-900 border-b border-gray-800 px-4 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push('/groups')} className="text-gray-400 hover:text-white transition text-sm">
            ← Back
          </button>
          <div className="w-8 h-8 bg-blue-600/20 rounded-full flex items-center justify-center text-blue-400 font-bold text-sm">
            {group?.name?.[0]?.toUpperCase() ?? '?'}
          </div>
          <h1 className="text-white font-semibold text-sm">{group?.name}</h1>
        </div>

        {/* ── POLLING STATUS INDICATOR ──────────────────────────────
            isFetching = true while a background poll is running
            → shows a spinner to make the polling VISIBLE during demo  */}
        <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg px-3 py-1.5 flex items-center gap-2">
          {isFetching ? (
            <span className="w-3 h-3 border-2 border-yellow-400/30 border-t-yellow-400 rounded-full animate-spin" />
          ) : (
            <span className="w-2 h-2 bg-yellow-400 rounded-full" />
          )}
          <div>
            <p className="text-yellow-400 text-xs font-medium leading-none">Polling every 10s</p>
            {lastUpdated && (
              <p className="text-yellow-300/50 text-xs leading-none mt-0.5">
                Updated {lastUpdated}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ── MESSAGES ────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.length === 0 && (
          <p className="text-center text-gray-600 text-sm pt-10">
            No messages yet. Say hello!
          </p>
        )}

        {messages.map(msg => {
          if (msg.type === 'SYSTEM') {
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
              <div className={`max-w-xs lg:max-w-md flex flex-col ${own ? 'items-end' : 'items-start'}`}>
                {!own && (
                  <span className="text-gray-500 text-xs mb-1 ml-1">{msg.user?.name}</span>
                )}
                <div className={`rounded-2xl px-4 py-2.5 ${
                  own
                    ? 'bg-blue-600 text-white rounded-br-sm'
                    : 'bg-gray-800 text-gray-100 rounded-bl-sm'
                }`}>
                  <p className="text-sm leading-relaxed">{msg.content}</p>
                </div>
                <span className="text-gray-600 text-xs mt-1 mx-1">
                  {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>
          );
        })}

        <div ref={messagesEndRef} />
      </div>

      {/* ── INPUT BAR ───────────────────────────────────────────── */}
      <form onSubmit={handleSend} className="bg-gray-900 border-t border-gray-800 px-4 py-3 flex gap-3 shrink-0">
        <input
          value={content}
          onChange={e => setContent(e.target.value)}
          placeholder="Type a message..."
          className="flex-1 bg-gray-800 border border-gray-700 text-white placeholder-gray-500 px-4 py-2.5 rounded-xl focus:outline-none focus:border-blue-500 text-sm transition"
          disabled={sendMutation.isPending}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend(e as unknown as React.FormEvent);
            }
          }}
        />
        <button
          type="submit"
          disabled={sendMutation.isPending || !content.trim()}
          className="bg-blue-600 hover:bg-blue-500 text-white px-5 py-2.5 rounded-xl text-sm font-medium disabled:opacity-40 transition"
        >
          {sendMutation.isPending
            ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin block" />
            : 'Send'}
        </button>
      </form>
    </div>
  );
}
