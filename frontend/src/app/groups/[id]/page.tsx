'use client';
// PHASE 1 — REST API ONLY
// This is the simplest version: user must manually refresh to see new messages.
// No real-time, no polling, no WebSocket.
// Every action is a direct HTTP request (REST API call).

import { useEffect, useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getMessages, sendMessage, getGroup } from '@/lib/api';
import { isLoggedIn } from '@/lib/auth';
import { Message, Group } from '@/types';

export default function ChatPage() {
  const params = useParams();       // reads the [id] from the URL, e.g. /groups/3 → id = "3"
  const router = useRouter();       // lets us navigate to other pages
  const groupId = Number(params.id); // convert "3" (string) to 3 (number)

  const [messages, setMessages] = useState<Message[]>([]);  // list of messages shown on screen
  const [group, setGroup] = useState<Group | null>(null);         // group info (name, etc.)
  const [content, setContent] = useState('');               // what the user is typing
  const [sending, setSending] = useState(false);            // disables send button while waiting
  const messagesEndRef = useRef<HTMLDivElement>(null);       // reference to the bottom of the chat

  useEffect(() => {
    // This runs once when the page loads
    if (!isLoggedIn()) {
      router.push('/auth'); // not logged in → send to login page
      return;
    }
    fetchGroup();
    fetchMessages();
  }, [groupId]);

  // Auto-scroll to newest message whenever messages list changes
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const fetchGroup = async () => {
    try {
      const res = await getGroup(groupId); // GET /groups/:id
      setGroup(res.data);
    } catch {
      router.push('/groups');
    }
  };

  const fetchMessages = async () => {
    try {
      const res = await getMessages(groupId); // GET /groups/:id/messages
      setMessages(res.data.data);
    } catch (err) {
      console.error('Failed to fetch messages:', err);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || sending) return;

    setSending(true);
    try {
      await sendMessage(groupId, content); // POST /groups/:id/messages
      setContent('');
      await fetchMessages(); // re-fetch all messages to show the one we just sent
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 flex flex-col">
      {/* Header */}
      <div className="bg-gray-800 p-4 flex items-center gap-3">
        <button
          onClick={() => router.push('/groups')}
          className="text-gray-400 hover:text-white"
        >
          ← Back
        </button>
        <h1 className="text-white font-bold">{group?.name}</h1>
        <span className="ml-auto text-yellow-500 text-xs">
          Phase 1 — REST only (refresh to see new messages)
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map(msg => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.type === 'SYSTEM' ? 'items-center' : 'items-start'}`}
          >
            {msg.type === 'SYSTEM' ? (
              <div className="bg-blue-900/30 border border-blue-700 rounded-xl p-4 max-w-lg w-full">
                <p className="text-blue-400 text-xs font-medium mb-2">AI Daily Summary</p>
                <p className="text-gray-300 text-sm whitespace-pre-wrap">{msg.content}</p>
              </div>
            ) : (
              <div className="max-w-xs lg:max-w-md">
                <p className="text-gray-500 text-xs mb-1">
                  {msg.user?.name} • {new Date(msg.createdAt).toLocaleTimeString()}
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

      {/* Input */}
      <form onSubmit={handleSend} className="bg-gray-800 p-4 flex gap-3">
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
