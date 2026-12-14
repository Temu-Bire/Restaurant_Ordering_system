import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import type { DomainEvent, UserDisabledPayload } from '@app/contracts/events.js';
import { Role } from '@app/contracts/roles.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UserQueryDto } from './dto/user-query.dto.js';
import { toPublicUser, type PublicUser } from './public-user.js';
import * as bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
  ) {}

  async create(dto: CreateUserDto, actorId: string): Promise<PublicUser> {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
    });
    if (!actor) {
      throw new NotFoundException('Actor not found');
    }

    const globalRole = dto.role ?? dto.globalRole ?? Role.CUSTOMER;

    if (!this.canAssignRole(actor.globalRole as Role, globalRole)) {
      throw new ForbiddenException(
        `Cannot assign role ${globalRole} - insufficient authority`,
      );
    }

    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existing) {
      throw new ConflictException('Email already in use');
    }

    const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);

    const user = await this.prisma.$transaction(async (tx) => {
      const created: any = await tx.user.create({
        data: {
          email: dto.email,
          password: passwordHash,
          fullName: dto.fullName,
          phone: dto.phone,
          globalRole: globalRole as any,
          isActive: dto.isActive ?? true,
        },
      });

      const event: DomainEvent = {
        id: crypto.randomUUID(),
        type: EVENT_NAMES.USER_REGISTERED,
        version: 1,
        occurredAt: new Date().toISOString(),
        correlationId: crypto.randomUUID(),
        data: {
          userId: created.id,
          email: created.email,
          fullName: created.fullName,
          globalRole: created.globalRole,
        },
      };

      await this.outbox.save(event, tx);
      return created;
    });

    this.logger.log(`User created: ${user.id} by ${actorId}`);
    return toPublicUser(user);
  }

  async list(query: UserQueryDto, _actorId: string): Promise<PublicUser[]> {
    const where: any = {};

    if (query.search) {
      where.OR = [
        { fullName: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (query.globalRole) {
      where.globalRole = query.globalRole;
    }

    if (query.isActive !== undefined) {
      where.isActive = query.isActive === 'true';
    }

    const users = await this.prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    return users.map((user) => toPublicUser(user));
  }

  async findById(id: string, _actorId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return toPublicUser(user);
  }

  /** Internal contact lookup used by the Notification Service for email. */
  async getContact(id: string): Promise<{
    id: string;
    email: string;
    fullName: string;
    globalRole: string;
    isActive: boolean;
  }> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        fullName: true,
        globalRole: true,
        isActive: true,
      },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      globalRole: String(user.globalRole),
      isActive: user.isActive,
    };
  }

  async update(id: string, dto: UpdateUserDto, actorId: string): Promise<PublicUser> {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
    });
    if (!actor) {
      throw new NotFoundException('Actor not found');
    }

    const user = await this.prisma.user.findUnique({
      where: { id },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const nextRole = dto.role ?? dto.globalRole;

    if (nextRole && !this.canAssignRole(actor.globalRole as Role, nextRole)) {
      throw new ForbiddenException(
        `Cannot assign role ${nextRole} - insufficient authority`,
      );
    }

    if (actorId === id && nextRole && nextRole !== user.globalRole) {
      throw new BadRequestException('You cannot change your own role');
    }

    if (actorId === id && dto.isActive === false) {
      throw new BadRequestException('Cannot disable your own account');
    }

    if (dto.email && dto.email !== user.email) {
      const existing = await this.prisma.user.findUnique({
        where: { email: dto.email },
      });
      if (existing) {
        throw new ConflictException('Email already in use');
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id },
        data: {
          fullName: dto.fullName ?? user.fullName,
          email: dto.email ?? user.email,
          phone: dto.phone ?? user.phone,
          globalRole: (nextRole ?? user.globalRole) as any,
          isActive: dto.isActive ?? user.isActive,
        },
        });

      const event: DomainEvent = {
        id: crypto.randomUUID(),
        type: EVENT_NAMES.USER_UPDATED,
        version: 1,
        occurredAt: new Date().toISOString(),
        correlationId: crypto.randomUUID(),
        data: {
          userId: updatedUser.id,
          email: updatedUser.email,
          fullName: updatedUser.fullName,
          phone: updatedUser.phone,
          avatarUrl: updatedUser.avatarUrl,
        },
      };

      await this.outbox.save(event, tx);
      return updatedUser;
    });

    this.logger.log(`User updated: ${id} by ${actorId}`);
    return toPublicUser(updated);
  }

  async remove(id: string, actorId: string): Promise<{ id: string; deleted: true }> {
    if (actorId === id) {
      throw new BadRequestException('You cannot delete your own account');
    }

    const user = await this.prisma.user.findUnique({
      where: { id },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (String(user.globalRole) === Role.ADMIN) {
      throw new BadRequestException('Super administrator accounts cannot be deleted');
    }

    await this.prisma.user.delete({ where: { id } });

    this.logger.log(`User deleted: ${id} by ${actorId}`);
    return { id, deleted: true };
  }

  async disable(id: string, actorId: string): Promise<void> {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
    });
    if (!actor) {
      throw new NotFoundException('Actor not found');
    }

    const user = await this.prisma.user.findUnique({
      where: { id },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (!user.isActive) {
      return;
    }

    if (id === actorId) {
      throw new BadRequestException('Cannot disable your own account');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: { isActive: false },
      });

      const event: DomainEvent<UserDisabledPayload> = {
        id: crypto.randomUUID(),
        type: EVENT_NAMES.USER_DISABLED,
        version: 1,
        occurredAt: new Date().toISOString(),
        correlationId: crypto.randomUUID(),
        data: {
          userId: id,
          disabledBy: actorId,
          disabledAt: new Date().toISOString(),
        },
      };

      await this.outbox.save(event, tx);
    });

    this.logger.log(`User disabled: ${id} by ${actorId}`);
  }

  async enable(id: string, actorId: string): Promise<PublicUser> {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
    });
    if (!actor) {
      throw new NotFoundException('Actor not found');
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: { isActive: true },
    });

    this.logger.log(`User enabled: ${id} by ${actorId}`);
    return toPublicUser(updated);
  }

  private canAssignRole(actorRole: Role, _targetRole: Role): boolean {
    return actorRole === Role.ADMIN;
  }
}
