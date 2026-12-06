import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

interface AuthenticatedSocket extends Socket {
  userId?: string;
  userRole?: string;
  branchIds?: string[];
}

@WebSocketGateway({
  namespace: '/notifications',
  cors: {
    origin: '*', // Configure appropriately for production
    credentials: true,
  },
})
@Injectable()
export class NotificationsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(NotificationsGateway.name);
  private readonly connectedClients = new Map<string, AuthenticatedSocket>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async handleConnection(client: AuthenticatedSocket): Promise<void> {
    try {
      // Extract token from handshake auth or headers
      const token = client.handshake.auth?.token || client.handshake.headers?.authorization?.replace('Bearer ', '');
      
      if (!token) {
        this.logger.warn(`Client ${client.id} connected without token - disconnecting`);
        client.disconnect();
        return;
      }

      // Verify JWT
      const secret = this.configService.get('JWT_SECRET');
      if (!secret) {
        this.logger.error('JWT_SECRET not configured');
        client.disconnect();
        return;
      }

      const payload = this.jwtService.verify(token, { secret });
      
      // Attach user info to socket
      client.userId = payload.sub;
      client.userRole = payload.role;
      client.branchIds = payload.branchIds || [];

      // Store connected client
      this.connectedClients.set(client.id, client);

      // Join user-specific room
      client.join(`user:${client.userId}`);

      // Join branch rooms if authorized
      const branchIds = client.branchIds ?? [];
      for (const branchId of branchIds) {
        client.join(`branch:${branchId}`);
      }

      this.logger.log(`Client ${client.id} connected as user ${client.userId} (role: ${client.userRole})`);
    } catch (error: unknown) {
      this.logger.warn(`Client ${client.id} authentication failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      client.disconnect();
    }
  }

  handleDisconnect(client: AuthenticatedSocket): void {
    this.connectedClients.delete(client.id);
    this.logger.log(`Client ${client.id} disconnected`);
  }

  @SubscribeMessage('joinBranch')
  async handleJoinBranch(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { branchId: string },
  ): Promise<{ success: boolean; error?: string }> {
    if (!client.branchIds?.includes(data.branchId)) {
      return { success: false, error: 'Not authorized for this branch' };
    }
    
    client.join(`branch:${data.branchId}`);
    return { success: true };
  }

  @SubscribeMessage('leaveBranch')
  async handleLeaveBranch(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { branchId: string },
  ): Promise<{ success: boolean }> {
    client.leave(`branch:${data.branchId}`);
    return { success: true };
  }

  // Public methods for services to send notifications
  async sendToUser(userId: string, event: string, data: any): Promise<void> {
    this.server.to(`user:${userId}`).emit(event, data);
  }

  async sendToBranch(branchId: string, event: string, data: any): Promise<void> {
    this.server.to(`branch:${branchId}`).emit(event, data);
  }

  async sendToAll(event: string, data: any): Promise<void> {
    this.server.emit(event, data);
  }

  // Get connected user count
  getConnectedUserCount(): number {
    return this.connectedClients.size;
  }

  // Check if user is connected
  isUserConnected(userId: string): boolean {
    for (const client of this.connectedClients.values()) {
      if (client.userId === userId) return true;
    }
    return false;
  }
}