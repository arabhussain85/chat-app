// ═══════════════════════════════════════════════════════════════════
// chat.gateway.ts — THE WEBSOCKET SERVER (Phase 3)
//
// ─── WHAT IS A WEBSOCKET? ───────────────────────────────────────────
//
//  HTTP (Phase 1 & 2):
//    Browser ──── "give me messages" ────► Server
//    Browser ◄─── "here are messages" ─── Server
//    Connection CLOSES. Client must always ask first.
//
//  WebSocket (Phase 3):
//    Browser ◄════════════════════════════► Server  (permanent open pipe)
//    Server can PUSH data any time without browser asking.
//    No more polling. No more waiting 10 seconds.
//
//  Real-life analogy:
//    HTTP      = sending letters (ask → wait → reply → done)
//    WebSocket = a phone call (line stays open, both talk freely)
//
// ─── WHAT IS SOCKET.IO? ─────────────────────────────────────────────
//  Socket.IO sits ON TOP of WebSockets and adds:
//  1. Named EVENTS  → socket.emit('send-message', data)
//                     socket.on('new-message', handler)
//  2. ROOMS         → groups of sockets, broadcast to all in a room
//  3. Auto-reconnect → if connection drops, it reconnects automatically
//
// ─── WHAT IS A GATEWAY? (NestJS concept) ────────────────────────────
//  Controller = handles HTTP requests
//  Gateway    = handles WebSocket events (same idea, different protocol)
//
// ─── HOW TO ADD NEW FEATURES ────────────────────────────────────────
//  New event from client → add @SubscribeMessage('event-name') method
//  Push to a group room  → this.server.to(`group:${id}`).emit(...)
//  Push to one user      → this.server.to(`user:${id}`).emit(...)
// ═══════════════════════════════════════════════════════════════════

import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../database/database.service';

// @WebSocketGateway() — marks this class as a WebSocket server
// cors: { origin: '*' } — allow frontend (localhost:3001) to connect
@WebSocketGateway({ cors: { origin: '*' } })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {

  // @WebSocketServer() — gives us the master Socket.IO server object
  // Used to broadcast to rooms: this.server.to('group:5').emit(...)
  @WebSocketServer()
  server: Server;

  constructor(
    private db: DatabaseService,
    private jwt: JwtService,
  ) {}

  // ══════════════════════════════════════════════════════════════════
  // LIFECYCLE 1 — handleConnection
  // Fires automatically when a browser opens a WebSocket connection.
  // This is the "someone picked up the phone" moment.
  //
  // 'client' = one Socket = one specific browser tab
  // Each connected tab gets its own unique client.id
  // ══════════════════════════════════════════════════════════════════
  async handleConnection(client: Socket) {
    try {
      // Frontend sends JWT in the handshake auth:
      //   io('http://localhost:3000', { auth: { token: 'eyJ...' } })
      // Server reads it here:
      const token = client.handshake.auth?.token as string;

      if (!token) {
        client.disconnect(); // no token = unauthorized
        return;
      }

      // jwt.verify() checks signature + expiry. Throws if invalid.
      // Returns payload: { sub: 3, email: 'a@b.com' }
      const payload = this.jwt.verify<{ sub: number; email: string }>(token);

      // Store userId ON the socket — server-side only, not sent to client
      // Any handler can later read: client.data.userId
      client.data.userId = payload.sub;

      console.log(`[WS] ✅ User ${payload.sub} connected | socket: ${client.id}`);
    } catch {
      client.emit('auth-error', { message: 'Invalid token' });
      client.disconnect();
    }
  }

  // ══════════════════════════════════════════════════════════════════
  // LIFECYCLE 2 — handleDisconnect
  // Fires when a client disconnects (tab closed, navigated away, network drop).
  // Socket.IO auto-removes them from all rooms — no manual cleanup needed.
  // ══════════════════════════════════════════════════════════════════
  handleDisconnect(client: Socket) {
    console.log(`[WS] ❌ Socket ${client.id} disconnected`);
  }

  // ══════════════════════════════════════════════════════════════════
  // EVENT 1 — join-room
  //
  // Client sends:  socket.emit('join-room', { groupId: 5 })
  // Server action: client.join('group:5')
  // Server replies: socket.emit('joined', { groupId: 5 })
  //
  // WHAT IS A ROOM?
  //   A room is a named group of sockets. Just a label.
  //   When you broadcast to a room, only sockets IN that room receive it.
  //
  //   User A, B, C join room 'group:5'
  //   Server: this.server.to('group:5').emit('new-message', msg)
  //   → A gets it ✓  B gets it ✓  C gets it ✓
  //   → User D (in different group) gets NOTHING ✓
  // ══════════════════════════════════════════════════════════════════
  @SubscribeMessage('join-room')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { groupId: number },
  ) {
    // Security: check they're actually a member of this group
    const member = await this.db.groupMember.findUnique({
      where: {
        userId_groupId: {
          userId: client.data.userId,
          groupId: data.groupId,
        },
      },
    });

    if (!member) {
      client.emit('error', { message: 'You are not a member of this group' });
      return;
    }

    // Put this socket into the room
    const roomName = `group:${data.groupId}`;
    client.join(roomName);

    // Confirm to client that they're in
    client.emit('joined', { groupId: data.groupId });
    console.log(`[WS] User ${client.data.userId} → joined room ${roomName}`);
  }

  // ══════════════════════════════════════════════════════════════════
  // EVENT 2 — send-message
  //
  // Client sends: socket.emit('send-message', { groupId: 5, content: 'hello' })
  //
  // Server:
  //   1. Validates membership
  //   2. Saves message to PostgreSQL
  //   3. Broadcasts 'new-message' to everyone in 'group:5'
  //
  // THE KEY DIFFERENCE vs Phase 2:
  //   Phase 2: send → REST POST → saved → polling picks it up in ≤10s
  //   Phase 3: send → socket event → saved → ALL users get it in <100ms
  // ══════════════════════════════════════════════════════════════════
  @SubscribeMessage('send-message')
  async handleMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { groupId: number; content: string },
  ) {
    if (!data.content?.trim()) return;

    const member = await this.db.groupMember.findUnique({
      where: {
        userId_groupId: {
          userId: client.data.userId,
          groupId: data.groupId,
        },
      },
    });

    if (!member) {
      client.emit('error', { message: 'Not a member of this group' });
      return;
    }

    // Save to DB — same Prisma call as messages.service.ts
    const message = await this.db.message.create({
      data: {
        content: data.content.trim(),
        userId: client.data.userId,
        groupId: data.groupId,
        type: 'USER',
      },
      include: {
        user: { select: { id: true, name: true, avatar: true } },
      },
    });

    // ─── BROADCAST ─────────────────────────────────────────────────
    // this.server.to('group:5') = everyone in that room
    // .emit('new-message', message) = push the event with data
    //
    // ALL connected users in this group receive it in milliseconds.
    // No polling. No waiting. Instant.
    // ───────────────────────────────────────────────────────────────
    this.server
      .to(`group:${data.groupId}`)
      .emit('new-message', message);

    console.log(`[WS] 💬 User ${client.data.userId} → group ${data.groupId}: "${data.content.trim()}"`);
  }

  // Called by Phase 4 (AI Summary) to push AI-generated summaries into the room
  broadcastSystemMessage(groupId: number, message: object) {
    this.server.to(`group:${groupId}`).emit('new-message', message);
  }
}
