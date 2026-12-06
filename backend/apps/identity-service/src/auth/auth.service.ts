import {
  Injectable,
  Logger,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { Role, type JwtPayload } from '@app/contracts/roles.js';
import {
  EVENT_NAMES,
  DomainEvent,
  UserDisabledPayload,
} from '@app/contracts/events.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';

const SALT_ROUNDS = 12;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly outbox: TransactionalOutbox,
  ) {}

  async register(dto: RegisterDto): Promise<{
    userId: string;
    email: string;
    token: string;
  }> {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);
    const globalRole = dto.globalRole ?? Role.CUSTOMER;

    const user = await this.prisma.$transaction(async (tx) => {
      const created: any = await tx.user.create({
        data: {
          email: dto.email,
          password: passwordHash,
          fullName: dto.fullName,
          phone: dto.phone,
          globalRole,
          isActive: true,
        },
      });

      const event: DomainEvent = {
        id: crypto.randomUUID(),
        type: EVENT_NAMES.USER_REGISTERED,
        version: 1,
        occurredAt: new Date().toISOString(),
        correlationId: crypto.randomUUID(),
        branchId: null,
        data: {
          userId: created.id,
          email: created.email,
          fullName: created.fullName,
          globalRole: created.globalRole,
          branchMemberships: [],
        },
      };

      await this.outbox.save(event, tx);
      return created;
    });

    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      globalRole: (user as any).globalRole,
      branchMemberships: [],
    };
    const token = this.jwtService.sign(payload);

    this.logger.log(`User registered: ${user.id}`);
    return { userId: user.id, email: user.email, token };
  }

  async login(dto: LoginDto): Promise<{
    userId: string;
    email: string;
    globalRole: string;
    branchMemberships: Array<{
      branchId: string;
      role: string;
      isDefault: boolean;
    }>;
    token: string;
  }> {
    const user: any = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: { branchMemberships: true },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.isActive) {
      throw new ForbiddenException('Account is disabled');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      globalRole: user.globalRole,
      branchMemberships: (user.branchMemberships ?? []).map((m: any) => ({
        branchId: m.branchId,
        role: m.role,
        isDefault: m.isDefault,
      })),
    };

    const token = this.jwtService.sign(payload);
    this.logger.log(`User logged in: ${user.id}`);

    return {
      userId: user.id,
      email: user.email,
      globalRole: user.globalRole,
      branchMemberships: payload.branchMemberships,
      token,
    };
  }

  async getProfile(userId: string): Promise<{
    id: string;
    email: string;
    fullName: string;
    phone: string | null;
    globalRole: string;
    isActive: boolean;
    avatarUrl: string | null;
    createdAt: Date;
    updatedAt: Date;
    branchMemberships: Array<{
      branchId: string;
      role: string;
      isDefault: boolean;
    }>;
  }> {
    const user: any = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { branchMemberships: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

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

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<{ id: string; email: string; fullName: string; phone: string | null }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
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
        where: { id: userId },
        data: {
          fullName: dto.fullName ?? user.fullName,
          phone: dto.phone ?? user.phone,
          email: dto.email ?? user.email,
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

    this.logger.log(`User profile updated: ${userId}`);
    return {
      id: updated.id,
      email: updated.email,
      fullName: updated.fullName,
      phone: updated.phone,
    };
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const isPasswordValid = await bcrypt.compare(
      dto.currentPassword,
      user.password,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const newPasswordHash = await bcrypt.hash(dto.newPassword, SALT_ROUNDS);

    await this.prisma.user.update({
      where: { id: userId },
      data: { password: newPasswordHash },
    });

    this.logger.log(`Password changed for user: ${userId}`);
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (!user) {
      return;
    }
    this.logger.log(`Password reset requested for: ${user.email}`);
  }

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    this.logger.log(`Password reset attempted with token`);
    throw new ForbiddenException('Password reset not yet implemented');
  }

  async disableUser(userId: string, actorId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (!user.isActive) {
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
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
          userId,
          disabledBy: actorId,
          disabledAt: new Date().toISOString(),
        },
      };

      await this.outbox.save(event, tx);
    });

    this.logger.log(`User disabled: ${userId} by ${actorId}`);
  }

  async validateUserPassword(
    email: string,
    password: string,
  ): Promise<{ userId: string; email: string } | null> {
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user || !user.isActive) {
      return null;
    }

    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      return null;
    }

    return { userId: user.id, email: user.email };
  }
}
