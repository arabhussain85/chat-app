// ═══════════════════════════════════════════════════════════════════
// chat.gateway.ts — THE WEBSOCKET SERVER (Phase 3)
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

interface AuthenticatedSocket extends Socket {
  data: {
    userId: number;
  };
}

// @WebSocketGateway() — marks this class as a WebSocket server
// cors: { origin: '*' } — allow frontend (localhost:3001) to connect
@WebSocketGateway({ cors: { origin: '*' } })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  // @WebSocketServer() — gives us the master Socket.IO server object
  @WebSocketServer()
  server: Server;

  constructor(
    private db: DatabaseService,
    private jwt: JwtService,
  ) {}

  handleConnection(client: AuthenticatedSocket) {
    try {
      const token = client.handshake.auth?.token as string;

      if (!token) {
        client.disconnect();
        return;
      }

      const payload = this.jwt.verify<{ sub: number; email: string }>(token);
      client.data.userId = payload.sub;

      console.log(
        `[WS] ✅ User ${payload.sub} connected | socket: ${client.id}`,
      );
    } catch {
      client.emit('auth-error', { message: 'Invalid token' });
      client.disconnect();
    }
  }

  handleDisconnect(client: AuthenticatedSocket) {
    console.log(`[WS] ❌ Socket ${client.id} disconnected`);
  }

  @SubscribeMessage('join-room')
  async handleJoinRoom(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { groupId: number },
  ) {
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

    const roomName = `group:${data.groupId}`;
    await client.join(roomName);

    client.emit('joined', { groupId: data.groupId });
    console.log(`[WS] User ${client.data.userId} → joined room ${roomName}`);
  }

  @SubscribeMessage('send-message')
  async handleMessage(
    @ConnectedSocket() client: AuthenticatedSocket,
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

    this.server.to(`group:${data.groupId}`).emit('new-message', message);

    console.log(
      `[WS] 💬 User ${client.data.userId} → group ${data.groupId}: "${data.content.trim()}"`,
    );
  }

  broadcastSystemMessage(groupId: number, message: object) {
    this.server.to(`group:${groupId}`).emit('new-message', message);
  }
}
