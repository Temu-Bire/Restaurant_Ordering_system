import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

interface AuthenticatedSocket extends Socket {
  userId?: string;
  globalRole?: string;
  branchId?: string;
}

@WebSocketGateway({
  cors: {
    origin: '*',
  },
  namespace: '/kitchen',
})
export class KitchenGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(KitchenGateway.name);
  private readonly connectedClients = new Map<string, AuthenticatedSocket>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  afterInit(server: Server) {
    this.logger.log('Kitchen WebSocket Gateway initialized');
  }

  async handleConnection(client: AuthenticatedSocket) {
    try {
      // Extract token from handshake auth or headers
      const token = client.handshake.auth?.token || client.handshake.headers?.authorization?.replace('Bearer ', '');
      
      if (!token) {
        this.logger.warn(`Client ${client.id} connected without token`);
        client.disconnect();
        return;
      }

      // Verify JWT
      const secret = this.config.get<string>('jwt.secret') || this.config.get<string>('JWT_SECRET');
      const payload = this.jwtService.verify(token, { secret });

      client.userId = payload.sub;
      client.globalRole = payload.globalRole;
      client.branchId = payload.branchId;

      this.connectedClients.set(client.id, client);
      this.logger.log(`Client connected: ${client.id} (user: ${client.userId}, branch: ${client.branchId})`);

      // Join branch-specific room
      if (client.branchId) {
        client.join(`branch:${client.branchId}`);
      }

      // Join role-specific room
      if (client.globalRole) {
        client.join(`role:${client.globalRole}`);
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Invalid token for client ${client.id}: ${errorMsg}`);
      client.disconnect();
    }
  }

  handleDisconnect(client: AuthenticatedSocket) {
    this.connectedClients.delete(client.id);
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('subscribe:tickets')
  handleSubscribeTickets(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { branchId?: string },
  ) {
    if (data.branchId && client.branchId === data.branchId) {
      client.join(`tickets:${data.branchId}`);
      return { success: true, message: `Subscribed to tickets for branch ${data.branchId}` };
    }
    if (client.branchId) {
      client.join(`tickets:${client.branchId}`);
      return { success: true, message: `Subscribed to tickets for branch ${client.branchId}` };
    }
    return { success: false, message: 'No branch ID available' };
  }

  @SubscribeMessage('subscribe:station')
  handleSubscribeStation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { stationId: string },
  ) {
    client.join(`station:${data.stationId}`);
    return { success: true, message: `Subscribed to station ${data.stationId}` };
  }

  @SubscribeMessage('unsubscribe:station')
  handleUnsubscribeStation(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() data: { stationId: string },
  ) {
    client.leave(`station:${data.stationId}`);
    return { success: true, message: `Unsubscribed from station ${data.stationId}` };
  }

  // Method to broadcast ticket updates to branch room
  broadcastTicketUpdate(branchId: string, ticket: any) {
    this.server.to(`branch:${branchId}`).emit('ticket:updated', ticket);
  }

  // Method to broadcast ticket creation to branch room
  broadcastTicketCreated(branchId: string, ticket: any) {
    this.server.to(`branch:${branchId}`).emit('ticket:created', ticket);
  }

  // Method to broadcast item updates to station room
  broadcastItemUpdate(stationId: string, item: any) {
    this.server.to(`station:${stationId}`).emit('item:updated', item);
  }

  // Method to broadcast ticket status change
  broadcastTicketStatusChange(branchId: string, ticketId: string, status: string) {
    this.server.to(`branch:${branchId}`).emit('ticket:status', { ticketId, status });
  }
}