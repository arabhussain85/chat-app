// ═══════════════════════════════════════════════════════════════════
// socket.ts — manages the WebSocket connection (Phase 3)
//
// ─── WHY THIS FILE EXISTS ───────────────────────────────────────────
//  When a React component re-renders (which happens a lot), we don't
//  want to create a new WebSocket connection each time — that would
//  open dozens of duplicate connections.
//
//  Solution: keep ONE connection in a module-level variable.
//  This is called a SINGLETON pattern.
//
//  getSocket(token) → creates connection if none exists, returns it
//  disconnectSocket() → closes it (call when user logs out)
//
// ─── HOW SOCKET.IO CLIENT WORKS ─────────────────────────────────────
//  1. io(url, options) → opens a WebSocket connection to the server
//  2. socket.emit('event', data) → send an event TO the server
//  3. socket.on('event', handler) → listen for events FROM the server
//  4. socket.disconnect() → close the connection
//
// ─── HOW TO UPDATE ──────────────────────────────────────────────────
//  Backend on different port? Change 'http://localhost:3000'
//  Named namespace? Change to 'http://localhost:3000/chat'
//  Force WebSocket only (no HTTP fallback)?
//    Add: transports: ['websocket']
// ═══════════════════════════════════════════════════════════════════

import { io, Socket } from 'socket.io-client';

// Module-level variable — lives for the entire browser session
// null = not connected yet
let socket: Socket | null = null;

export const getSocket = (token: string): Socket => {
  if (!socket) {
    // io(url, options) — connects to our NestJS WebSocket server
    //
    // auth: { token } — sent inside the WebSocket handshake
    //   The backend reads it in handleConnection():
    //   client.handshake.auth?.token
    //
    // This is how the server knows WHO is connecting.
    // Same JWT token the REST API uses — same authentication.
    socket = io('http://localhost:3000', {
      auth: { token },
    });
  }
  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect(); // sends a disconnect packet, closes the pipe
    socket = null;       // clear reference so next getSocket() creates fresh
  }
};
