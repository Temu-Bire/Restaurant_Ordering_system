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
import {
  EVENT_NAMES,
  DomainEvent,
  UserDisabledPayload,
} from '@app/contracts/events.js';
import { Role } from '@app/contracts/roles.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UserQueryDto } from './dto/user-query.dto.js';
import * as bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
  ) {}

  async create(dto: CreateUserDto, actorId: string): Promise<any> {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
    });
    if (!actor) {
      throw new NotFoundException('Actor not found');
    }

    if (
      dto.globalRole &&
      !this.canAssignRole(actor.globalRole as Role, dto.globalRole)
    ) {
      throw new ForbiddenException(
        `Cannot assign role ${dto.globalRole} - insufficient authority`,
      );
    }

    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existing) {
      throw new ConflictException('Email already in use');
    }

    const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);
    const globalRole = dto.globalRole ?? Role.CUSTOMER;

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: dto.email,
          password: passwordHash,
          fullName: dto.fullName,
          phone: dto.phone,
          globalRole,
          isActive: true,
        },
      });

      if (dto.branchId && dto.branchRole) {
        await tx.branchMembership.create({
          data: {
            userId: created.id,
            branchId: dto.branchId,
            role: dto.branchRole,
            isDefault: true,
          },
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
          branchMemberships: dto.branchId
            ? [{ branchId: dto.branchId, role: dto.branchRole, isDefault: true }]
            : [],
        },
      };

      await this.outbox.save(event, tx);
      return created;
    });

    this.logger.log(`User created: ${user.id} by ${actorId}`);
    return this.formatUser(user);
  }

  async list(query: UserQueryDto, actorId: string): Promise<any> {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
    });
    if (!actor) {
      throw new NotFoundException('Actor not found');
    }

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

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        include: { branchMemberships: true },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data: users.map((u) => this.formatUser(u)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findById(id: string, actorId: string): Promise<any> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { branchMemberships: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.formatUser(user);
  }

  async update(id: string, dto: UpdateUserDto, actorId: string): Promise<any> {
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

    if (
      dto.globalRole &&
      !this.canAssignRole(actor.globalRole as Role, dto.globalRole)
    ) {
      throw new ForbiddenException(
        `Cannot assign role ${dto.globalRole} - insufficient authority`,
      );
    }

    if (dto.isActive === false && id === actorId) {
      throw new BadRequestException('Cannot disable your own account');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id },
        data: {
          fullName: dto.fullName ?? user.fullName,
          phone: dto.phone ?? user.phone,
          globalRole: dto.globalRole ?? user.globalRole,
          isActive: dto.isActive ?? user.isActive,
        },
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
    return this.formatUser(updated);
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

  async enable(id: string, actorId: string): Promise<any> {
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
    return this.formatUser(updated);
  }

  async getBranchMemberships(userId: string, actorId: string): Promise<any> {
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
  ): Promise<any> {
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

  private formatUser(user: any): any {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      globalRole: user.globalRole,
      isActive: user.isActive,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      branchMemberships: (user.branchMemberships ?? []).map((m: any) => ({
        branchId: m.branchId,
        role: m.role,
        isDefault: m.isDefault,
      })),
    };
  }
}
