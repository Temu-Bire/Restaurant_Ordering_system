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
          globalRole,
          isActive: dto.isActive ?? true,
        },
      });

      const memberships: Array<{ branchId: string; role: Role; isDefault: boolean }> = [];

      if (dto.branchId && dto.branchRole) {
        const membership = await tx.branchMembership.create({
          data: {
            userId: created.id,
            branchId: dto.branchId,
            role: dto.branchRole,
            isDefault: true,
          },
        });
        memberships.push({
          branchId: membership.branchId,
          role: membership.role as Role,
          isDefault: membership.isDefault,
        });
      }

      const event: DomainEvent = {
        id: crypto.randomUUID(),
        type: EVENT_NAMES.USER_REGISTERED,
        version: 1,
        occurredAt: new Date().toISOString(),
        correlationId: crypto.randomUUID(),
        branchId: dto.branchId ?? null,
        data: {
          userId: created.id,
          email: created.email,
          fullName: created.fullName,
          globalRole: created.globalRole,
          branchMemberships: memberships,
        },
      };

      await this.outbox.save(event, tx);
      return { ...created, branchMemberships: memberships };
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
      include: { branchMemberships: true },
      orderBy: { createdAt: 'desc' },
    });

    return users.map((user) => toPublicUser(user));
  }

  async findById(id: string, _actorId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { branchMemberships: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return toPublicUser(user);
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
          globalRole: nextRole ?? user.globalRole,
          isActive: dto.isActive ?? user.isActive,
        },
        include: { branchMemberships: true },
      });

      const event: DomainEvent = {
        id: crypto.randomUUID(),
        type: EVENT_NAMES.USER_UPDATED,
        version: 1,
        occurredAt: new Date().toISOString(),
        correlationId: crypto.randomUUID(),
        branchId: null,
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

    if (user.globalRole === Role.SUPER_ADMIN) {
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
        branchId: null,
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
      include: { branchMemberships: true },
    });

    this.logger.log(`User enabled: ${id} by ${actorId}`);
    return toPublicUser(updated);
  }

  async getBranchMemberships(userId: string, _actorId: string) {
    const memberships = await this.prisma.branchMembership.findMany({
      where: { userId },
    });
    return memberships.map((m) => ({
      branchId: m.branchId,
      role: m.role,
      isDefault: m.isDefault,
    }));
  }

  async addBranchMembership(
    userId: string,
    dto: { branchId: string; role: string; isDefault?: boolean },
    actorId: string,
  ) {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
    });
    if (!actor) {
      throw new NotFoundException('Actor not found');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const role = dto.role as Role;
    if (!this.canAssignRole(actor.globalRole as Role, role)) {
      throw new ForbiddenException(
        `Cannot assign role ${dto.role} - insufficient authority`,
      );
    }

    const membership = await this.prisma.branchMembership.upsert({
      where: {
        userId_branchId: {
          userId,
          branchId: dto.branchId,
        },
      },
      update: {
        role,
        isDefault: dto.isDefault ?? false,
      },
      create: {
        userId,
        branchId: dto.branchId,
        role,
        isDefault: dto.isDefault ?? false,
      },
    });

    this.logger.log(
      `Branch membership added: user ${userId} -> branch ${dto.branchId} (${dto.role}) by ${actorId}`,
    );

    return {
      branchId: membership.branchId,
      role: membership.role,
      isDefault: membership.isDefault,
    };
  }

  async removeBranchMembership(
    userId: string,
    branchId: string,
    actorId: string,
  ): Promise<void> {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
    });
    if (!actor) {
      throw new NotFoundException('Actor not found');
    }

    const membership = await this.prisma.branchMembership.findUnique({
      where: {
        userId_branchId: {
          userId,
          branchId,
        },
      },
    });
    if (!membership) {
      throw new NotFoundException('Branch membership not found');
    }

    await this.prisma.branchMembership.delete({
      where: {
        userId_branchId: {
          userId,
          branchId,
        },
      },
    });

    this.logger.log(
      `Branch membership removed: user ${userId} -> branch ${branchId} by ${actorId}`,
    );
  }

  private canAssignRole(actorRole: Role, targetRole: Role): boolean {
    const roleHierarchy: Record<Role, number> = {
      [Role.SUPER_ADMIN]: 7,
      [Role.HQ_MANAGER]: 6,
      [Role.BRANCH_MANAGER]: 5,
      [Role.CASHIER]: 4,
      [Role.WAITER]: 3,
      [Role.CHEF]: 3,
      [Role.INVENTORY_CLERK]: 3,
      [Role.CUSTOMER]: 1,
    };
    return roleHierarchy[actorRole] >= roleHierarchy[targetRole];
  }
}
