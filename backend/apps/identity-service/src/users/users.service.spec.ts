import { vi, type Mock } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { Role } from '@app/contracts/roles.js';
import { NotFoundException, ConflictException, ForbiddenException, BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';

const mockPrisma = {
  user: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
  branchMembership: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    upsert: vi.fn(),
    delete: vi.fn(),
  },
  $transaction: vi.fn(async (arg: any) => {
    if (typeof arg === 'function') return arg(mockPrisma);
    return Promise.all(arg);
  }),
};

const mockOutbox = {
  save: vi.fn(async () => 'outbox-id-123'),
};

describe('UsersService', () => {
  let service: UsersService;
  let prisma: typeof mockPrisma;

  beforeEach(async () => {
    vi.clearAllMocks();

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

    const mockLookups = (actorRole: Role, existingByEmail: any = null) => {
      prisma.user.findUnique.mockImplementation(({ where }: any) => {
        if (where?.id === actorId) {
          return Promise.resolve({ id: actorId, globalRole: actorRole });
        }
        if (where?.email === dto.email) {
          return Promise.resolve(existingByEmail);
        }
        return Promise.resolve(null);
      });
    };

    it('should create a user successfully', async () => {
      mockLookups(Role.SUPER_ADMIN);
      prisma.user.create.mockResolvedValue({
        id: 'user-1',
        email: 'newuser@example.com',
        fullName: 'New User',
        globalRole: Role.CASHIER,
        branchMemberships: [],
      });

      const result = await service.create(dto, actorId);

      expect(result.email).toBe('newuser@example.com');
      expect(mockOutbox.save).toHaveBeenCalled();
      const createArg = prisma.user.create.mock.calls[0][0];
      expect(createArg.data.password).not.toBe(dto.password);
      expect(await bcrypt.compare(dto.password, createArg.data.password)).toBe(true);
    });

    it('should throw ConflictException for duplicate email', async () => {
      mockLookups(Role.SUPER_ADMIN, { id: 'existing', email: dto.email });

      await expect(service.create(dto, actorId)).rejects.toThrow(ConflictException);
    });

    it('should throw ForbiddenException for insufficient role authority', async () => {
      mockLookups(Role.CUSTOMER);

      await expect(service.create({ ...dto, globalRole: Role.SUPER_ADMIN }, actorId))
        .rejects.toThrow(ForbiddenException);
    });
  });

  describe('list', () => {
    it('should return paginated users', async () => {
      prisma.user.findUnique.mockImplementation(({ where }: any) =>
        Promise.resolve(
          where?.id === 'admin-1'
            ? { id: 'admin-1', globalRole: Role.SUPER_ADMIN }
            : null,
        ),
      );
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
      prisma.user.findUnique.mockImplementation(({ where }: any) =>
        Promise.resolve(
          where?.id === 'actor-1'
            ? { id: 'actor-1', globalRole: Role.SUPER_ADMIN }
            : { id: 'target-1', isActive: true },
        ),
      );
      prisma.user.update.mockResolvedValue({});

      await service.disable('target-1', 'actor-1');

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'target-1' },
        data: { isActive: false },
      });
      expect(mockOutbox.save).toHaveBeenCalled();
    });

    it('should throw BadRequestException for self-disable', async () => {
      prisma.user.findUnique.mockImplementation(({ where }: any) =>
        Promise.resolve({
          id: where?.id,
          globalRole: Role.SUPER_ADMIN,
          isActive: true,
        }),
      );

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