'use client';
import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getMessages, getGroup } from '@/lib/api';
import { getToken, isLoggedIn, getCurrentUser } from '@/lib/auth';
import { getSocket, disconnectSocket } from '@/lib/socket';
import { Message } from '@/types';
import { Socket } from 'socket.io-client';

function avatarColor(name: string) {
  const colors = ['#6366f1','#7c3aed','#db2777','#059669','#d97706','#ef4444','#0284c7','#16a34a'];
  return colors[(name?.charCodeAt(0) ?? 0) % colors.length];
}

function formatTime(dateStr: string) {
  return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateLabel(dateStr: string) {
  const d = new Date(dateStr);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

// Group consecutive messages from same user (for cleaner display)
function groupMessages(messages: Message[]) {
  type Group = { msgs: Message[]; date: string };
  const groups: Group[] = [];
  let lastDate = '';
  let lastUserId: number | undefined;

  for (const msg of messages) {
    const date = new Date(msg.createdAt).toDateString();
    if (date !== lastDate || msg.type === 'SYSTEM') {
      groups.push({ msgs: [msg], date });
      lastDate = date;
      lastUserId = msg.user?.id;
    } else if (msg.user?.id === lastUserId) {
      groups[groups.length - 1].msgs.push(msg);
    } else {
      groups.push({ msgs: [msg], date });
      lastUserId = msg.user?.id;
    }
  }
  return groups;
}

export default function ChatPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const groupId = Number(params.id);

  const [content, setContent] = useState('');
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const currentUser = getCurrentUser();

  const { data: group } = useQuery({
    queryKey: ['group', groupId],
    queryFn: async () => (await getGroup(groupId)).data,
    enabled: isLoggedIn(),
  });

  const { data: messagesResponse, isLoading: loadingMsgs } = useQuery({
    queryKey: ['messages', groupId],
    queryFn: async () => (await getMessages(groupId)).data,
    enabled: isLoggedIn(),
  });

  const messages: Message[] = messagesResponse?.data ?? [];
  const grouped = groupMessages(messages);

  // Track which dates we've shown separators for
  const shownDates = new Set<string>();

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // WebSocket setup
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

    socket.on('new-message', (newMessage: Message) => {
      queryClient.setQueryData(
        ['messages', groupId],
        (old: typeof messagesResponse) => {
          if (!old) return old;
          // Avoid duplicates
          if (old.data.some((m: Message) => m.id === newMessage.id)) return old;
          return { ...old, data: [...old.data, newMessage] };
        },
      );
    });

    socket.on('error', (err: { message: string }) => console.error('[WS]', err.message));
    socket.on('disconnect', () => setConnected(false));

    return () => {
      socket.off('connect');
      socket.off('new-message');
      socket.off('error');
      socket.off('disconnect');
      disconnectSocket();
    };
  }, [groupId]);

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = content.trim();
    if (!text || !socketRef.current) return;
    socketRef.current.emit('send-message', { groupId, content: text });
    setContent('');
    inputRef.current?.focus();
  };

  const isOwn = (msg: Message) =>
    !!msg.user?.id && currentUser?.id === msg.user.id;

  return (
    <div className="h-screen flex flex-col" style={{ background: '#f8fafc' }}>

      {/* ── HEADER ─────────────────────────────────────────────── */}
      <header className="bg-white border-b border-gray-100 px-4 sm:px-6 py-3 flex items-center justify-between shrink-0 z-10">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push('/groups')}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/>
            </svg>
          </button>

          <div className="w-9 h-9 rounded-xl flex items-center justify-center text-sm font-bold text-white shrink-0"
            style={{ background: avatarColor(group?.name ?? 'G') }}>
            {group?.name?.[0]?.toUpperCase() ?? '?'}
          </div>

          <div>
            <h1 className="font-semibold text-gray-900 text-sm leading-none">{group?.name ?? '...'}</h1>
            <p className="text-gray-400 text-xs mt-0.5">
              {group?._count?.members ?? '—'} members
            </p>
          </div>
        </div>

        {/* WebSocket status pill */}
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
          connected
            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
            : 'bg-gray-50 border-gray-200 text-gray-500'
        }`}>
          <span className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`} />
          {connected ? 'Live' : 'Connecting...'}
        </div>
      </header>

      {/* ── MESSAGES ───────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
        {loadingMsgs ? (
          // Skeleton loading
          <div className="space-y-4 max-w-3xl mx-auto">
            {[1,2,3,4].map(i => (
              <div key={i} className={`flex gap-3 ${i % 2 === 0 ? 'flex-row-reverse' : ''}`}>
                <div className="w-8 h-8 rounded-full bg-gray-200 animate-pulse shrink-0" />
                <div className={`space-y-1.5 ${i % 2 === 0 ? 'items-end' : 'items-start'} flex flex-col`}>
                  <div className="h-3 bg-gray-200 rounded animate-pulse" style={{ width: `${60 + i * 20}px` }} />
                  <div className="h-10 bg-gray-200 rounded-2xl animate-pulse" style={{ width: `${120 + i * 30}px` }} />
                </div>
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
              style={{ background: '#ede9fe' }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="#7c3aed">
                <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
              </svg>
            </div>
            <h3 className="font-semibold text-gray-900 mb-1">No messages yet</h3>
            <p className="text-gray-400 text-sm">Be the first to say something!</p>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-1 pb-2">
            {grouped.map((group, gi) => {
              const dateLabel = group.date;
              const showDate = !shownDates.has(dateLabel);
              if (showDate) shownDates.add(dateLabel);
              const firstMsg = group.msgs[0];

              if (firstMsg.type === 'SYSTEM') {
                return (
                  <div key={`sys-${gi}`}>
                    {showDate && (
                      <div className="flex items-center gap-3 my-5">
                        <div className="flex-1 h-px bg-gray-200" />
                        <span className="text-xs font-medium text-gray-400 shrink-0">
                          {formatDateLabel(firstMsg.createdAt)}
                        </span>
                        <div className="flex-1 h-px bg-gray-200" />
                      </div>
                    )}
                    <div className="flex justify-center my-3">
                      <div className="rounded-2xl border p-4 max-w-xl w-full"
                        style={{ background: '#faf5ff', borderColor: '#e9d5ff' }}>
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-base">🤖</span>
                          <span className="text-xs font-semibold uppercase tracking-wider"
                            style={{ color: '#7c3aed' }}>AI Daily Summary</span>
                          <span className="ml-auto text-xs text-purple-300">
                            {formatTime(firstMsg.createdAt)}
                          </span>
                        </div>
                        <p className="text-sm leading-relaxed" style={{ color: '#4c1d95' }}>
                          {firstMsg.content}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              }

              const own = isOwn(firstMsg);
              const senderName = firstMsg.user?.name ?? 'Unknown';
              const senderColor = avatarColor(senderName);

              return (
                <div key={`grp-${gi}`}>
                  {showDate && (
                    <div className="flex items-center gap-3 my-5">
                      <div className="flex-1 h-px bg-gray-200" />
                      <span className="text-xs font-medium text-gray-400 shrink-0">
                        {formatDateLabel(firstMsg.createdAt)}
                      </span>
                      <div className="flex-1 h-px bg-gray-200" />
                    </div>
                  )}

                  <div className={`flex gap-3 mt-4 ${own ? 'flex-row-reverse' : 'flex-row'}`}>
                    {/* Avatar — shown once per group */}
                    <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 mt-0.5"
                      style={{ background: senderColor }}>
                      {senderName[0]?.toUpperCase()}
                    </div>

                    <div className={`flex flex-col gap-1 max-w-xs sm:max-w-sm lg:max-w-md ${own ? 'items-end' : 'items-start'}`}>
                      {/* Sender name — only for others */}
                      {!own && (
                        <span className="text-xs font-semibold text-gray-500 px-1">
                          {senderName}
                        </span>
                      )}

                      {/* Messages in this group */}
                      {group.msgs.map((msg, mi) => (
                        <div key={msg.id} className="flex items-end gap-2">
                          {own && (
                            <span className="text-xs text-gray-300 shrink-0 mb-0.5 opacity-0 group-hover:opacity-100">
                              {formatTime(msg.createdAt)}
                            </span>
                          )}

                          <div
                            className={`px-4 py-2.5 text-sm leading-relaxed shadow-sm ${
                              own
                                ? 'text-white rounded-2xl rounded-br-md'
                                : 'text-gray-900 rounded-2xl rounded-bl-md'
                            } ${mi === group.msgs.length - 1 && own ? 'rounded-br-sm' : ''}
                              ${mi === group.msgs.length - 1 && !own ? 'rounded-bl-sm' : ''}`}
                            style={{
                              background: own ? '#6366f1' : '#ffffff',
                              border: own ? 'none' : '1px solid #f1f5f9',
                            }}
                          >
                            {msg.content}
                          </div>

                          {!own && (
                            <span className="text-xs text-gray-300 shrink-0 mb-0.5">
                              {formatTime(msg.createdAt)}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* ── INPUT BAR ──────────────────────────────────────────── */}
      <div className="bg-white border-t border-gray-100 px-4 sm:px-6 py-4 shrink-0">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-end gap-3 bg-white border border-gray-200 rounded-2xl px-4 py-3 focus-within:border-indigo-300 focus-within:ring-2 focus-within:ring-indigo-100 transition">
            <textarea
              ref={inputRef}
              value={content}
              onChange={e => {
                setContent(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
              }}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={connected ? 'Type a message... (Enter to send)' : 'Connecting to server...'}
              disabled={!connected}
              rows={1}
              className="flex-1 resize-none text-sm text-gray-900 placeholder-gray-400 focus:outline-none bg-transparent leading-relaxed"
              style={{ maxHeight: '120px', minHeight: '24px' }}
            />

            <button
              onClick={() => handleSend()}
              disabled={!connected || !content.trim()}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white transition shrink-0"
              style={{
                background: (!connected || !content.trim()) ? '#e0e7ff' : '#6366f1',
                cursor: (!connected || !content.trim()) ? 'default' : 'pointer',
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
              </svg>
            </button>
          </div>

          <p className="text-center text-xs text-gray-300 mt-2">
            {connected
              ? 'Real-time · messages delivered instantly via WebSocket'
              : 'Connecting to WebSocket server...'}
          </p>
        </div>
      </div>
    </div>
  );
}
