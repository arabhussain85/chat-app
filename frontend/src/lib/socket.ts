// socket.ts — manages the single WebSocket connection for the whole app
//
// WHY A SINGLETON?
//   We don't want to create a new WebSocket connection every time a component
//   re-renders. One connection per browser tab is enough.
//   This file keeps ONE socket instance and reuses it.
//
// HOW IT WORKS:
//   1. getSocket(token) → creates the connection if it doesn't exist, returns it
//   2. disconnectSocket() → closes the connection (call on logout or page exit)
//
// HOW TO UPDATE:
//   - Change the URL if your backend moves to a different port
//   - Add 'transports: ["websocket"]' to force WebSocket (skip HTTP long-polling fallback)
//   - Change the namespace: io('http://localhost:3000/chat') for a named namespace

import { io, Socket } from 'socket.io-client';

// Module-level variable — persists for the entire browser session
let socket: Socket | null = null;

export const getSocket = (token: string): Socket => {
  if (!socket) {
    // io(url, options) — creates the Socket.IO connection
    // auth: { token } — this is sent in the WebSocket handshake
    //   The backend reads it in: client.handshake.auth?.token
    socket = io('http://localhost:3000', {
      auth: { token },
    });
  }
  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect(); // closes the WebSocket connection
    socket = null;       // clear the reference so next call creates a new one
  }
};
