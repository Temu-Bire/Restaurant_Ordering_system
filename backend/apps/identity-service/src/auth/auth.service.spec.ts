import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@app/contracts/roles.js';
import { UnauthorizedException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';

const mockPrisma = {
  user: {
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  $transaction: jest.fn(async (fn: any) => fn(mockPrisma)),
};

const mockOutbox = {
  save: jest.fn(async () => 'outbox-id-123'),
};

describe('AuthService', () => {
  let service: AuthService;
  let prisma: typeof mockPrisma;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: TransactionalOutbox, useValue: mockOutbox },
        { provide: JwtService, useValue: { sign: jest.fn(() => 'mock-token') } },
      ],
    }).compile();

    service = module.get(AuthService);
    prisma = module.get(PrismaService);
  });

  describe('register', () => {
    const registerDto = {
      email: 'test@example.com',
      password: 'Password123!',
      fullName: 'Test User',
    };

    it('should register a new user successfully', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: 'user-1',
        email: 'test@example.com',
        fullName: 'Test User',
        globalRole: Role.CUSTOMER,
        branchMemberships: [],
      });

      const result = await service.register(registerDto);

      expect(result.userId).toBe('user-1');
      expect(result.email).toBe('test@example.com');
      expect(result.token).toBe('mock-token');
      expect(prisma.user.create).toHaveBeenCalled();
      expect(mockOutbox.save).toHaveBeenCalled();
    });

    it('should throw ConflictException for duplicate email', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'test@example.com',
      });

      await expect(service.register(registerDto)).rejects.toThrow(ConflictException);
    });

    it('should hash the password', async () => {
      const hashSpy = jest.spyOn(bcrypt, 'hash').mockResolvedValue('hashed-password' as never);
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: 'user-1',
        email: 'test@example.com',
        fullName: 'Test User',
        globalRole: Role.CUSTOMER,
      });

      await service.register(registerDto);

      expect(hashSpy).toHaveBeenCalledWith('Password123!', 12);
      hashSpy.mockRestore();
    });
  });

  describe('login', () => {
    it('should login with valid credentials', async () => {
      const user = {
        id: 'user-1',
        email: 'test@example.com',
        password: await bcrypt.hash('Password123!', 12),
        isActive: true,
        globalRole: Role.CUSTOMER,
        branchMemberships: [],
      };
      prisma.user.findUnique.mockResolvedValue(user);

      const result = await service.login({
        email: 'test@example.com',
        password: 'Password123!',
      });

      expect(result.userId).toBe('user-1');
      expect(result.token).toBe('mock-token');
    });

    it('should throw UnauthorizedException for invalid credentials', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.login({
        email: 'test@example.com',
        password: 'wrongpassword',
      })).rejects.toThrow(UnauthorizedException);
    });

    it('should throw ForbiddenException for disabled account', async () => {
      const user = {
        id: 'user-1',
        email: 'test@example.com',
        password: await bcrypt.hash('Password123!', 12),
        isActive: false,
        globalRole: Role.CUSTOMER,
        branchMemberships: [],
      };
      prisma.user.findUnique.mockResolvedValue(user);

      await expect(service.login({
        email: 'test@example.com',
        password: 'Password123!',
      })).rejects.toThrow(ForbiddenException);
    });
  });

  describe('changePassword', () => {
    it('should change password with valid current password', async () => {
      const user = {
        id: 'user-1',
        password: await bcrypt.hash('oldPassword123!', 12),
      };
      prisma.user.findUnique.mockResolvedValue(user);
      prisma.user.update.mockResolvedValue({});

      const hashSpy = jest.spyOn(bcrypt, 'hash').mockResolvedValue('new-hash' as never);

      await service.changePassword('user-1', {
        currentPassword: 'oldPassword123!',
        newPassword: 'newPassword123!',
      });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { password: 'new-hash' },
      });
      hashSpy.mockRestore();
    });

    it('should throw UnauthorizedException for wrong current password', async () => {
      const user = {
        id: 'user-1',
        password: await bcrypt.hash('oldPassword123!', 12),
      };
      prisma.user.findUnique.mockResolvedValue(user);

      await expect(service.changePassword('user-1', {
        currentPassword: 'wrongpassword',
        newPassword: 'newPassword123!',
      })).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('getProfile', () => {
    it('should return user profile', async () => {
      const user = {
        id: 'user-1',
        email: 'test@example.com',
        fullName: 'Test User',
        phone: null,
        globalRole: Role.CUSTOMER,
        isActive: true,
        avatarUrl: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        branchMemberships: [],
      };
      prisma.user.findUnique.mockResolvedValue(user);

      const result = await service.getProfile('user-1');

      expect(result.id).toBe('user-1');
      expect(result.email).toBe('test@example.com');
    });

    it('should throw NotFoundException for missing user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.getProfile('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('validateUserPassword', () => {
    it('should return user for valid credentials', async () => {
      const user = {
        id: 'user-1',
        email: 'test@example.com',
        isActive: true,
        password: await bcrypt.hash('Password123!', 12),
      };
      prisma.user.findUnique.mockResolvedValue(user);

      const result = await service.validateUserPassword('test@example.com', 'Password123!');

      expect(result).toEqual({ userId: 'user-1', email: 'test@example.com' });
    });

    it('should return null for inactive user', async () => {
      const user = {
        id: 'user-1',
        email: 'test@example.com',
        isActive: false,
        password: await bcrypt.hash('Password123!', 12),
      };
      prisma.user.findUnique.mockResolvedValue(user);

      const result = await service.validateUserPassword('test@example.com', 'Password123!');

      expect(result).toBeNull();
    });
  });
});