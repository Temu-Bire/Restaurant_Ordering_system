import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Server, Socket } from 'socket.io';
import type { JwtPayload } from '@app/contracts/roles.js';

interface AuthenticatedSocket extends Socket {
  data: Socket['data'] & {
    userId?: string;
    globalRole?: string;
  };
}

export interface LiveNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  data?: unknown;
  createdAt: string;
}

/**
 * Socket.IO gateway for live notifications (FR-67).
 *
 * Clients connect with `io(gatewayUrl + '/notifications', { auth: { token } })`.
 * Each authenticated socket joins `user:<id>` and `role:<ROLE>` rooms, so both
 * per-customer and per-role (chef/waiter/admin) live updates are possible.
 */
@WebSocketGateway({
  namespace: '/notifications',
  cors: { origin: true, credentials: true },
})
export class NotificationGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(NotificationGateway.name);

  constructor(private readonly jwtService: JwtService) {}

  afterInit(): void {
    this.logger.log('Notification WebSocket gateway initialized');
  }

  handleConnection(client: AuthenticatedSocket): void {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ||
        client.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');

      if (!token) {
        client.disconnect();
        return;
      }

      const payload = this.jwtService.verify<JwtPayload>(token, {
        secret: process.env.JWT_SECRET,
      });

      client.data.userId = payload.sub;
      client.data.globalRole = payload.globalRole;
      client.join(`user:${payload.sub}`);
      if (payload.globalRole) {
        client.join(`role:${payload.globalRole}`);
      }
    } catch {
      this.logger.warn(`Rejected socket ${client.id}: invalid token`);
      client.disconnect();
    }
  }

  handleDisconnect(client: AuthenticatedSocket): void {
    this.logger.debug(`Socket disconnected: ${client.id}`);
  }

  emitToUser(userId: string, event: string, payload: LiveNotification): void {
    this.emit(`user:${userId}`, event, payload);
  }

  emitToRoles(roles: string[], event: string, payload: LiveNotification): void {
    for (const role of roles) {
      this.emit(`role:${role}`, event, payload);
    }
  }

  emitToRoom(room: string, event: string, payload: LiveNotification): void {
    this.emit(room, event, payload);
  }

  private emit(room: string, event: string, payload: LiveNotification): void {
    if (!this.server) return;
    this.server.to(room).emit(event, payload);
  }
}
