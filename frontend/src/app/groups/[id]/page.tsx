// src/app/groups/[id]/page.tsx
'use client';
import { useEffect, useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getMessages, sendMessage, getGroup } from '@/lib/api';
import { isLoggedIn } from '@/lib/auth';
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
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!isLoggedIn()) {
      router.push('/auth');
      return;
    }

    // Initial load
    fetchGroup();
    fetchMessages();

    // ========================================
    // PHASE 2 — POLLING IMPLEMENTATION
    // This is the core of Phase 2
    // ========================================
    intervalRef.current = setInterval(() => {
      fetchMessages();
      console.log('Polling: fetching new messages...');
    }, 10000); // every 10 seconds

    // Cleanup — stop polling when user leaves page
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [groupId]);

  // Auto scroll to bottom when new messages arrive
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
      const res = await getMessages(groupId);
      setMessages(res.data.data);
      setLastFetch(new Date());
    } catch (err) {
      console.error('Failed to fetch messages:', err);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || sending) return;

    setSending(true);
    try {
      await sendMessage(groupId, content);
      setContent('');
      // Fetch immediately after sending
      // Don't wait for the 10 second interval
      await fetchMessages();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 flex flex-col">
      {/* Header */}
      <div className="bg-gray-800 p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push('/groups')}
            className="text-gray-400 hover:text-white"
          >
            ← Back
          </button>
          <h1 className="text-white font-bold">{group?.name}</h1>
        </div>

        {/* Show last fetch time — proves polling is working */}
        {lastFetch && (
          <span className="text-gray-500 text-xs">
            Last updated: {lastFetch.toLocaleTimeString()}
            <span className="ml-2 text-yellow-500">
              (polling every 10s)
            </span>
          </span>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map(msg => (
          <div
            key={msg.id}
            className={`flex flex-col ${
              msg.type === 'SYSTEM'
                ? 'items-center'
                : 'items-start'
            }`}
          >
            {msg.type === 'SYSTEM' ? (
              // AI Summary message
              <div className="bg-blue-900/30 border border-blue-700 rounded-xl p-4 max-w-lg w-full">
                <p className="text-blue-400 text-xs font-medium mb-2">
                  🤖 AI Daily Summary
                </p>
                <p className="text-gray-300 text-sm whitespace-pre-wrap">
                  {msg.content}
                </p>
              </div>
            ) : (
              // Regular user message
              <div className="max-w-xs lg:max-w-md">
                <p className="text-gray-500 text-xs mb-1">
                  {msg.user?.name} •{' '}
                  {new Date(msg.createdAt).toLocaleTimeString()}
                </p>
                <div className="bg-gray-700 rounded-xl p-3">
                  <p className="text-white text-sm">{msg.content}</p>
                </div>
              </div>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Message Input */}
      <form
        onSubmit={handleSend}
        className="bg-gray-800 p-4 flex gap-3"
      >
        <input
          value={content}
          onChange={e => setContent(e.target.value)}
          placeholder="Type a message..."
          className="flex-1 bg-gray-700 text-white p-3 rounded-xl"
          disabled={sending}
        />
        <button
          type="submit"
          disabled={sending || !content.trim()}
          className="bg-blue-600 text-white px-6 rounded-xl disabled:opacity-50"
        >
          {sending ? '...' : 'Send'}
        </button>
      </form>
    </div>
  );
}