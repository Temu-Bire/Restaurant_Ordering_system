import {
  Injectable,
  Logger,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { unlink } from 'node:fs/promises';
import { basename, join } from 'node:path';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { Role, type JwtPayload } from '@app/contracts/roles.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import type { DomainEvent, UserDisabledPayload } from '@app/contracts/events.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { toPublicUser, type PublicUser } from '../users/public-user.js';
import { AVATAR_UPLOAD_DIR } from '../users/avatar-upload.options.js';

const SALT_ROUNDS = 12;

interface AvatarFile {
  filename: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly outbox: TransactionalOutbox,
  ) {}

  async register(dto: RegisterDto): Promise<{
    accessToken: string;
    token: string;
    user: PublicUser;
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
      globalRole: user.globalRole,
      branchMemberships: [],
    };
    const token = this.jwtService.sign(payload);

    this.logger.log(`User registered: ${user.id}`);
    return {
      accessToken: token,
      token,
      user: toPublicUser({ ...user, branchMemberships: [] }),
    };
  }

  async login(dto: LoginDto): Promise<{
    accessToken: string;
    token: string;
    user: PublicUser;
  }> {
    const user: any = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: { branchMemberships: true },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.isActive) {
      throw new ForbiddenException('This account is disabled. Please contact the restaurant.');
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

    return { accessToken: token, token, user: toPublicUser(user) };
  }

  async getProfile(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { branchMemberships: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return toPublicUser(user);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<PublicUser> {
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
          phone: dto.phone?.trim() ? dto.phone.trim() : null,
          address: dto.address?.trim() ? dto.address.trim() : null,
          email: dto.email ?? user.email,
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

    this.logger.log(`User profile updated: ${userId}`);
    return toPublicUser(updated);
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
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

  async setAvatar(userId: string, file: AvatarFile): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const avatarUrl = `/uploads/avatars/${file.filename}`;
    const previousAvatar = user.avatarUrl;

    try {
      const updated = await this.prisma.user.update({
        where: { id: userId },
        data: { avatarUrl },
        include: { branchMemberships: true },
      });

      if (previousAvatar && previousAvatar !== avatarUrl) {
        await this.deleteAvatarFile(previousAvatar);
      }

      return toPublicUser(updated);
    } catch (error) {
      await this.deleteAvatarFile(avatarUrl);
      throw error;
    }
  }

  async removeAvatar(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.avatarUrl) {
      await this.deleteAvatarFile(user.avatarUrl);
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: null },
      include: { branchMemberships: true },
    });

    return toPublicUser(updated);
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

  private async deleteAvatarFile(avatarUrl: string | null): Promise<void> {
    if (!avatarUrl) {
      return;
    }

    try {
      await unlink(join(AVATAR_UPLOAD_DIR, basename(avatarUrl)));
    } catch (error: any) {
      if (error?.code !== 'ENOENT') {
        this.logger.warn(`Could not delete avatar file: ${avatarUrl}`);
      }
    }
  }
}
