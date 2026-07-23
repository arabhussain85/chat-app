// chat.gateway.ts — THE WEBSOCKET SERVER
//
// What is a WebSocket?
//   HTTP (REST): Client asks → Server answers → connection closes.
//   WebSocket:   Client connects → permanent pipe stays open → both sides can send anytime.
//
// Why do we need this?
//   In Phase 2, the frontend asked "any new messages?" every 10 seconds.
//   That's wasteful. With WebSockets, when User A sends a message,
//   the server instantly pushes it to User B. No polling needed.
//
// How does Socket.IO work on top of WebSockets?
//   Socket.IO adds named "events" to raw WebSockets.
//   Instead of raw bytes, you send: socket.emit('event-name', data).
//   The other side listens: socket.on('event-name', (data) => {...}).
//
// HOW TO UPDATE THIS FILE:
//   - Add new @SubscribeMessage('event-name') to handle new client events
//   - Use this.server.to('room').emit('event', data) to push to a group
//   - Add new rooms for private messages (use `user:${userId}` as room name)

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

// @WebSocketGateway — makes this class handle WebSocket connections
// cors: { origin: '*' } — allow connections from any domain (frontend at localhost:3001)
// namespace: '/chat' — optional prefix. We use '/' (default) for simplicity.
@WebSocketGateway({ cors: { origin: '*' } })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {

  // @WebSocketServer() injects the Socket.IO server instance
  // We use this to broadcast messages to rooms
  @WebSocketServer()
  server: Server;

  // Inject our database and JWT services via constructor
  constructor(
    private db: DatabaseService,
    private jwt: JwtService,
  ) {}

  // ─── LIFECYCLE: CONNECTION ─────────────────────────────────────────────
  // Called automatically every time a client (browser) opens a WebSocket connection.
  // 'client' = the individual socket for this specific user.
  async handleConnection(client: Socket) {
    try {
      // The frontend sends its JWT token in the WebSocket handshake.
      // handshake.auth is a special Socket.IO field for initial auth data.
      const token = client.handshake.auth?.token as string;

      if (!token) {
        // No token = unauthorized → kick them out immediately
        client.disconnect();
        return;
      }

      // Verify the JWT. this.jwt.verify() throws if invalid or expired.
      const payload = this.jwt.verify<{ sub: number; email: string }>(token);

      // Store the userId ON the socket object itself.
      // client.data is a safe place to store per-connection data.
      // Now any handler can read client.data.userId.
      client.data.userId = payload.sub;

      console.log(`[WS] User ${payload.sub} connected (socket: ${client.id})`);
    } catch {
      // Invalid token → disconnect
      client.disconnect();
    }
  }

  // ─── LIFECYCLE: DISCONNECTION ──────────────────────────────────────────
  // Called when a client disconnects (browser tab closed, navigated away, network drop).
  handleDisconnect(client: Socket) {
    console.log(`[WS] Socket ${client.id} disconnected`);
  }

  // ─── EVENT: join-room ─────────────────────────────────────────────────
  // Client emits: socket.emit('join-room', { groupId: 5 })
  // Server: puts this socket into a "room" named 'group:5'
  //
  // WHY ROOMS?
  //   A Socket.IO "room" is just a label. All sockets in the same room
  //   receive messages when you do: this.server.to('group:5').emit(...)
  //   User A, B, C all join 'group:5' → server emits to 'group:5' → all three receive it.
  @SubscribeMessage('join-room')
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { groupId: number },
  ) {
    // Verify this user is actually a member of the group (security check)
    const member = await this.db.groupMember.findUnique({
      where: {
        userId_groupId: {
          userId: client.data.userId,
          groupId: data.groupId,
        },
      },
    });

    if (!member) {
      // Send an error back to THIS client only (not the whole room)
      client.emit('error', { message: 'You are not a member of this group' });
      return;
    }

    // Join the room! Now this socket gets all messages sent to `group:${data.groupId}`
    const roomName = `group:${data.groupId}`;
    client.join(roomName);

    // Confirm to the client that they're in the room
    client.emit('joined', { groupId: data.groupId });
    console.log(`[WS] User ${client.data.userId} joined room ${roomName}`);
  }

  // ─── EVENT: send-message ──────────────────────────────────────────────
  // Client emits: socket.emit('send-message', { groupId: 5, content: 'hello' })
  // Server: saves to DB, then broadcasts 'new-message' to the whole room
  @SubscribeMessage('send-message')
  async handleMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { groupId: number; content: string },
  ) {
    // Basic validation
    if (!data.content?.trim()) return;

    // Security: confirm user is still a member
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

    // Save message to PostgreSQL (same as the REST API did)
    const message = await this.db.message.create({
      data: {
        content: data.content.trim(),
        userId: client.data.userId,
        groupId: data.groupId,
        type: 'USER',
      },
      include: {
        // Include the user's name and avatar in the response
        user: { select: { id: true, name: true, avatar: true } },
      },
    });

    // Broadcast to EVERYONE in the room (including the sender)
    // this.server.to(room) targets the room
    // .emit('new-message', data) sends the event with the message data
    this.server
      .to(`group:${data.groupId}`)
      .emit('new-message', message);
  }

  // ─── HELPER: broadcast a system message (used by AI summary in Phase 4) ──
  // This is called from SummaryService to push AI summaries into the room in real-time.
  broadcastSystemMessage(groupId: number, message: object) {
    this.server.to(`group:${groupId}`).emit('new-message', message);
  }
}
