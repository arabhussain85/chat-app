'use client';
// PHASE 3 — REAL-TIME WEBSOCKET CHAT
// See full explanation in NOTES.md

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getMessages, getGroup } from '@/lib/api';
import { getToken, isLoggedIn, getCurrentUser } from '@/lib/auth';
import { getSocket, disconnectSocket } from '@/lib/socket';
import { Message } from '@/types';
import { Socket } from 'socket.io-client';

export default function ChatPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const groupId = Number(params.id);

  const [content, setContent] = useState('');
  const [connected, setConnected] = useState(false);
  const [sending, setSending] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const currentUser = getCurrentUser();

  const { data: group } = useQuery({
    queryKey: ['group', groupId],
    queryFn: async () => (await getGroup(groupId)).data,
    enabled: isLoggedIn(),
  });

  // Fetch message HISTORY once — no refetchInterval (WebSocket handles new messages)
  const { data: messagesResponse } = useQuery({
    queryKey: ['messages', groupId],
    queryFn: async () => (await getMessages(groupId)).data,
    enabled: isLoggedIn(),
  });

  const messages: Message[] = messagesResponse?.data ?? [];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // WEBSOCKET SETUP
  useEffect(() => {
    if (!isLoggedIn()) { router.push('/auth'); return; }
    const token = getToken();
    if (!token) return;

    // 1. Open connection (sends token in handshake for auth)
    const socket = getSocket(token);
    socketRef.current = socket;

    // 2. When connected, join the group room
    socket.on('connect', () => {
      setConnected(true);
      socket.emit('join-room', { groupId }); // tells server: "put me in group:5"
    });

    // 3. When server broadcasts 'new-message', add it to the cache
    socket.on('new-message', (newMessage: Message) => {
      queryClient.setQueryData(
        ['messages', groupId],
        (old: typeof messagesResponse) => {
          if (!old) return old;
          return { ...old, data: [...old.data, newMessage] }; // append
        },
      );
    });

    socket.on('error', (err: { message: string }) => console.error('[Socket]', err.message));
    socket.on('disconnect', () => setConnected(false));

    // Cleanup: remove listeners + close connection when leaving the page
    return () => {
      socket.off('connect');
      socket.off('new-message');
      socket.off('error');
      socket.off('disconnect');
      disconnectSocket();
    };
  }, [groupId]);

  // Send via WebSocket instead of HTTP POST
  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || !socketRef.current || sending) return;
    setSending(true);
    socketRef.current.emit('send-message', { groupId, content: content.trim() });
    setContent('');
    setSending(false);
  };

  const isOwnMessage = (msg: Message) =>
    msg.user?.id !== undefined && currentUser?.id === msg.user.id;

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col">
      {/* HEADER */}
      <div className="bg-gray-900 border-b border-gray-800 px-4 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push('/groups')} className="text-gray-400 hover:text-white transition text-sm">← Back</button>
          <div className="w-8 h-8 bg-blue-600/20 rounded-full flex items-center justify-center text-blue-400 font-bold text-sm">
            {group?.name?.[0]?.toUpperCase() ?? '?'}
          </div>
          <h1 className="text-white font-semibold text-sm">{group?.name}</h1>
        </div>

        {/* WebSocket status — green pulse = connected, gray = connecting */}
        <div className={`rounded-lg px-3 py-1.5 flex items-center gap-2 border ${connected ? 'bg-green-500/10 border-green-500/20' : 'bg-gray-500/10 border-gray-500/20'}`}>
          <span className={`w-2 h-2 rounded-full ${connected ? 'bg-green-400 animate-pulse' : 'bg-gray-400'}`} />
          <div>
            <p className={`text-xs font-medium leading-none ${connected ? 'text-green-400' : 'text-gray-400'}`}>
              {connected ? 'Live' : 'Connecting...'}
            </p>
            <p className="text-gray-600 text-xs leading-none mt-0.5">WebSocket</p>
          </div>
        </div>
      </div>

      {/* MESSAGES */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.length === 0 && (
          <p className="text-center text-gray-600 text-sm pt-10">No messages yet. Say hello!</p>
        )}
        {messages.map(msg => {
          if (msg.type === 'SYSTEM') {
            return (
              <div key={msg.id} className="flex justify-center">
                <div className="bg-blue-950/50 border border-blue-800/50 rounded-xl p-4 max-w-lg w-full">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-lg">🤖</span>
                    <span className="text-blue-400 text-xs font-semibold uppercase tracking-wide">AI Daily Summary</span>
                  </div>
                  <p className="text-gray-300 text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                </div>
              </div>
            );
          }
          const own = isOwnMessage(msg);
          return (
            <div key={msg.id} className={`flex ${own ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-xs lg:max-w-md flex flex-col ${own ? 'items-end' : 'items-start'}`}>
                {!own && <span className="text-gray-500 text-xs mb-1 ml-1">{msg.user?.name}</span>}
                <div className={`rounded-2xl px-4 py-2.5 ${own ? 'bg-blue-600 text-white rounded-br-sm' : 'bg-gray-800 text-gray-100 rounded-bl-sm'}`}>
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

      {/* INPUT */}
      <form onSubmit={handleSend} className="bg-gray-900 border-t border-gray-800 px-4 py-3 flex gap-3 shrink-0">
        <input
          value={content}
          onChange={e => setContent(e.target.value)}
          placeholder={connected ? 'Type a message...' : 'Connecting...'}
          className="flex-1 bg-gray-800 border border-gray-700 text-white placeholder-gray-500 px-4 py-2.5 rounded-xl focus:outline-none focus:border-blue-500 text-sm transition"
          disabled={!connected || sending}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(e as unknown as React.FormEvent); } }}
        />
        <button type="submit" disabled={!connected || sending || !content.trim()}
          className="bg-blue-600 hover:bg-blue-500 text-white px-5 py-2.5 rounded-xl text-sm font-medium disabled:opacity-40 transition">
          Send
        </button>
      </form>
    </div>
  );
}
