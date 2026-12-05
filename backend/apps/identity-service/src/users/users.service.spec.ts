import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { Role } from '@app/contracts/roles.js';
import { NotFoundException, ConflictException, ForbiddenException, BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';

const mockPrisma = {
  user: {
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
  },
  branchMembership: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    upsert: jest.fn(),
    delete: jest.fn(),
  },
  $transaction: jest.fn(async (fns: any[]) => {
    const results = [];
    for (const fn of fns) {
      results.push(fn(mockPrisma));
    }
    return Promise.all(results);
  }),
};

const mockOutbox = {
  save: jest.fn(async () => 'outbox-id-123'),
};

describe('UsersService', () => {
  let service: UsersService;
  let prisma: typeof mockPrisma;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: TransactionalOutbox, useValue: mockOutbox },
      ],
    }).compile();

    service = module.get(UsersService);
    prisma = module.get(PrismaService);
  });

  describe('create', () => {
    const actorId = 'admin-1';
    const dto = {
      email: 'newuser@example.com',
      password: 'Password123!',
      fullName: 'New User',
      globalRole: Role.CASHIER,
    };

    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue({
        id: actorId,
        globalRole: Role.SUPER_ADMIN,
      });
    });

    it('should create a user successfully', async () => {
      prisma.user.findUnique.mockResolvedValueOnce(null);
      prisma.user.create.mockResolvedValue({
        id: 'user-1',
        email: 'newuser@example.com',
        fullName: 'New User',
        globalRole: Role.CASHIER,
        branchMemberships: [],
      });

      const hashSpy = jest.spyOn(bcrypt, 'hash').mockResolvedValue('hashed' as never);

      const result = await service.create(dto, actorId);

      expect(result.email).toBe('newuser@example.com');
      expect(mockOutbox.save).toHaveBeenCalled();
      hashSpy.mockRestore();
    });

    it('should throw ConflictException for duplicate email', async () => {
      prisma.user.findUnique.mockResolvedValueOnce({
        id: 'existing',
        email: 'newuser@example.com',
      });

      await expect(service.create(dto, actorId)).rejects.toThrow(ConflictException);
    });

    it('should throw ForbiddenException for insufficient role authority', async () => {
      prisma.user.findUnique.mockResolvedValueOnce({
        id: actorId,
        globalRole: Role.CUSTOMER,
      });

      await expect(service.create({ ...dto, globalRole: Role.SUPER_ADMIN }, actorId))
        .rejects.toThrow(ForbiddenException);
    });
  });

  describe('list', () => {
    it('should return paginated users', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'admin-1',
        globalRole: Role.SUPER_ADMIN,
      });
      prisma.user.findMany.mockResolvedValue([
        { id: 'u1', email: 'a@test.com', fullName: 'User A', globalRole: Role.CUSTOMER, isActive: true, branchMemberships: [] },
      ]);
      prisma.user.count.mockResolvedValue(1);

      const result = await service.list({ page: 1, limit: 10 }, 'admin-1');

      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
      expect(result.meta.totalPages).toBe(1);
    });
  });

  describe('disable', () => {
    it('should disable a user', async () => {
      prisma.user.findUnique.mockResolvedValueOnce({
        id: 'actor-1',
        globalRole: Role.SUPER_ADMIN,
      });
      prisma.user.findUnique.mockResolvedValueOnce({
        id: 'target-1',
        isActive: true,
      });
      prisma.user.update.mockResolvedValue({});

      await service.disable('target-1', 'actor-1');

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'target-1' },
        data: { isActive: false },
      });
      expect(mockOutbox.save).toHaveBeenCalled();
    });

    it('should throw BadRequestException for self-disable', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'actor-1',
        globalRole: Role.SUPER_ADMIN,
      });

      await expect(service.disable('actor-1', 'actor-1'))
        .rejects.toThrow(BadRequestException);
    });
  });

  describe('canAssignRole', () => {
    it('should allow SUPER_ADMIN to assign any role', async () => {
      const service = new UsersService(mockPrisma as any, mockOutbox as any);
      // Access private method via type casting
      const result = (service as any).canAssignRole(Role.SUPER_ADMIN, Role.CUSTOMER);
      expect(result).toBe(true);
    });

    it('should not allow CUSTOMER to assign SUPER_ADMIN', async () => {
      const service = new UsersService(mockPrisma as any, mockOutbox as any);
      const result = (service as any).canAssignRole(Role.CUSTOMER, Role.SUPER_ADMIN);
      expect(result).toBe(false);
    });
  });
});