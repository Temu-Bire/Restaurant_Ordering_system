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
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    count: vi.fn(),
  },
  branchMembership: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    upsert: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
  },
  $transaction: vi.fn(async (fn: any) => fn(mockPrisma)),
};

const mockOutbox = {
  save: vi.fn(async () => 'outbox-id-123'),
};

describe('UsersService', () => {
  let service: UsersService;
  let prisma: typeof mockPrisma;

  beforeEach(async () => {
    vi.resetAllMocks();
    mockPrisma.$transaction.mockImplementation(async (fn: any) => fn(mockPrisma));
    mockOutbox.save.mockResolvedValue('outbox-id-123');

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
    const actor = {
      id: 'actor-1',
      email: 'admin@example.com',
      fullName: 'Admin User',
      globalRole: Role.SUPER_ADMIN,
      isActive: true,
      branchMemberships: [],
    };

    const createDto = {
      email: 'newuser@example.com',
      password: 'Password123!',
      fullName: 'New User',
      globalRole: Role.CASHIER,
      branchId: 'branch-1',
      branchRole: Role.CASHIER,
    };

    it('should create a new user successfully', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(actor) // actor lookup
        .mockResolvedValueOnce(null); // email check
      prisma.user.create.mockResolvedValue({
        id: 'user-1',
        ...createDto,
        password: 'hashed',
        globalRole: Role.CASHIER,
        isActive: true,
        branchMemberships: [],
      });
      prisma.branchMembership.create.mockResolvedValue({
        userId: 'user-1',
        branchId: 'branch-1',
        role: Role.CASHIER,
        isDefault: true,
      });

      const result = await service.create(createDto, actor.id);

      expect(result.id).toBe('user-1');
      expect(result.email).toBe(createDto.email);
      expect(prisma.user.create).toHaveBeenCalled();
      expect(mockOutbox.save).toHaveBeenCalled();
    });

    it('should throw NotFoundException if actor not found', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.create(createDto, 'nonexistent')).rejects.toThrow(NotFoundException);
    });

    it('should throw ConflictException for duplicate email', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(actor)
        .mockResolvedValueOnce({ id: 'existing', email: createDto.email });

      await expect(service.create(createDto, actor.id)).rejects.toThrow(ConflictException);
    });

    it('should throw ForbiddenException when assigning higher role', async () => {
      const lowActor = { ...actor, globalRole: Role.CASHIER };
      const highRoleDto = { ...createDto, globalRole: Role.SUPER_ADMIN };

      prisma.user.findUnique
        .mockResolvedValueOnce(lowActor)
        .mockResolvedValueOnce(null);

      await expect(service.create(highRoleDto, lowActor.id)).rejects.toThrow(ForbiddenException);
    });

    it('should hash the password', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(actor)
        .mockResolvedValueOnce(null);
      prisma.user.create.mockResolvedValue({
        id: 'user-1',
        email: createDto.email,
        fullName: createDto.fullName,
        password: 'hashed',
        globalRole: Role.CASHIER,
        isActive: true,
        branchMemberships: [],
      });
      prisma.branchMembership.create.mockResolvedValue({
        userId: 'user-1',
        branchId: 'branch-1',
        role: Role.CASHIER,
        isDefault: true,
      });

      await service.create(createDto, actor.id);

      const createArg = prisma.user.create.mock.calls[0][0];
      expect(createArg.data.password).not.toBe(createDto.password);
      expect(await bcrypt.compare(createDto.password, createArg.data.password)).toBe(true);
    });
  });

  describe('list', () => {
    const actor = { id: 'actor-1', globalRole: Role.SUPER_ADMIN, branchMemberships: [] };
    const users = [
      { id: 'user-1', email: 'user1@example.com', fullName: 'User 1', globalRole: Role.CUSTOMER, isActive: true, branchMemberships: [] },
      { id: 'user-2', email: 'user2@example.com', fullName: 'User 2', globalRole: Role.CASHIER, isActive: true, branchMemberships: [] },
    ];

    it('should return all users as an array', async () => {
      prisma.user.findUnique.mockResolvedValue(actor);
      prisma.user.findMany.mockResolvedValue(users);

      const result = await service.list({ page: 1, limit: 10 }, actor.id);

      expect(result).toHaveLength(2);
      expect(result[0].email).toBe('user1@example.com');
    });

    it('should filter by search term', async () => {
      prisma.user.findUnique.mockResolvedValue(actor);
      prisma.user.findMany.mockResolvedValue([users[0]]);
      prisma.user.count.mockResolvedValue(1);

      const result = await service.list({ search: 'User 1', page: 1, limit: 10 }, actor.id);

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              expect.objectContaining({ fullName: expect.any(Object) }),
              expect.objectContaining({ email: expect.any(Object) }),
            ]),
          }),
        }),
      );
    });

    it('should filter by globalRole', async () => {
      prisma.user.findUnique.mockResolvedValue(actor);
      prisma.user.findMany.mockResolvedValue([users[1]]);
      prisma.user.count.mockResolvedValue(1);

      await service.list({ globalRole: Role.CASHIER, page: 1, limit: 10 }, actor.id);

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ globalRole: Role.CASHIER }),
        }),
      );
    });
  });

  describe('findById', () => {
    const actor = { id: 'actor-1', globalRole: Role.SUPER_ADMIN, branchMemberships: [] };
    const user = { id: 'user-1', email: 'user@example.com', fullName: 'User', globalRole: Role.CUSTOMER, isActive: true, branchMemberships: [] };

    it('should return user by id', async () => {
      prisma.user.findUnique.mockResolvedValue(user);

      const result = await service.findById('user-1', actor.id);

      expect(result.id).toBe('user-1');
      expect(result.email).toBe('user@example.com');
    });

    it('should throw NotFoundException for missing user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.findById('nonexistent', actor.id)).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    const actor = { id: 'actor-1', globalRole: Role.SUPER_ADMIN, branchMemberships: [] };
    const user = { id: 'user-1', email: 'user@example.com', fullName: 'User', globalRole: Role.CUSTOMER, isActive: true, branchMemberships: [] };

    it('should update user', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(actor)
        .mockResolvedValueOnce(user);
      prisma.user.update.mockResolvedValue({ ...user, fullName: 'Updated User' });

      const result = await service.update('user-1', { fullName: 'Updated User' }, actor.id);

      expect(result.fullName).toBe('Updated User');
      expect(mockOutbox.save).toHaveBeenCalled();
    });

    it('should throw ForbiddenException when assigning higher role', async () => {
      const lowActor = { ...actor, globalRole: Role.CASHIER };
      prisma.user.findUnique
        .mockResolvedValueOnce(lowActor)
        .mockResolvedValueOnce(user);

      await expect(service.update('user-1', { globalRole: Role.SUPER_ADMIN }, lowActor.id)).rejects.toThrow(ForbiddenException);
    });

    it('should throw BadRequestException when disabling own account', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(actor)
        .mockResolvedValueOnce({ ...user, id: actor.id });

      await expect(service.update(actor.id, { isActive: false }, actor.id)).rejects.toThrow(BadRequestException);
    });
  });

  describe('disable', () => {
    const actor = { id: 'actor-1', globalRole: Role.SUPER_ADMIN, branchMemberships: [] };
    const user = { id: 'user-1', email: 'user@example.com', fullName: 'User', globalRole: Role.CUSTOMER, isActive: true, branchMemberships: [] };

    it('should disable user', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(actor)
        .mockResolvedValueOnce(user);
      prisma.user.update.mockResolvedValue({ ...user, isActive: false });

      await service.disable('user-1', actor.id);

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'user-1' }, data: { isActive: false } }),
      );
      expect(mockOutbox.save).toHaveBeenCalled();
    });

    it('should throw BadRequestException when disabling own account', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(actor)
        .mockResolvedValueOnce({ ...user, id: actor.id });

      await expect(service.disable(actor.id, actor.id)).rejects.toThrow(BadRequestException);
    });

    it('should return early if already disabled', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(actor)
        .mockResolvedValueOnce({ ...user, isActive: false });

      await service.disable('user-1', actor.id);

      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('enable', () => {
    const actor = { id: 'actor-1', globalRole: Role.SUPER_ADMIN, branchMemberships: [] };
    const user = { id: 'user-1', email: 'user@example.com', fullName: 'User', globalRole: Role.CUSTOMER, isActive: false, branchMemberships: [] };

    it('should enable user', async () => {
      prisma.user.findUnique.mockResolvedValue(actor);
      prisma.user.update.mockResolvedValue({ ...user, isActive: true });

      const result = await service.enable('user-1', actor.id);

      expect(result.isActive).toBe(true);
    });
  });

  describe('branch memberships', () => {
    const actor = { id: 'actor-1', globalRole: Role.SUPER_ADMIN, branchMemberships: [] };
    const user = { id: 'user-1', email: 'user@example.com', globalRole: Role.CUSTOMER, isActive: true, branchMemberships: [] };

    it('should get branch memberships', async () => {
      prisma.user.findUnique.mockResolvedValue(actor);
      prisma.branchMembership.findMany.mockResolvedValue([
        { branchId: 'branch-1', role: Role.CASHIER, isDefault: true },
      ]);

      const result = await service.getBranchMemberships('user-1', actor.id);

      expect(result).toHaveLength(1);
      expect(result[0].branchId).toBe('branch-1');
    });

    it('should add branch membership', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(actor)
        .mockResolvedValueOnce(user);
      prisma.branchMembership.upsert.mockResolvedValue({
        branchId: 'branch-1',
        role: Role.CASHIER,
        isDefault: true,
      });

      const result = await service.addBranchMembership('user-1', { branchId: 'branch-1', role: Role.CASHIER, isDefault: true }, actor.id);

      expect(result.branchId).toBe('branch-1');
      expect(result.role).toBe(Role.CASHIER);
    });

    it('should throw ForbiddenException when assigning higher branch role', async () => {
      const lowActor = { ...actor, globalRole: Role.CASHIER };
      prisma.user.findUnique
        .mockResolvedValueOnce(lowActor)
        .mockResolvedValueOnce(user);

      await expect(service.addBranchMembership('user-1', { branchId: 'branch-1', role: Role.BRANCH_MANAGER }, lowActor.id)).rejects.toThrow(ForbiddenException);
    });

    it('should remove branch membership', async () => {
      prisma.user.findUnique.mockResolvedValue(actor);
      prisma.branchMembership.findUnique.mockResolvedValue({ branchId: 'branch-1', userId: 'user-1' });
      prisma.branchMembership.delete.mockResolvedValue({});

      await service.removeBranchMembership('user-1', 'branch-1', actor.id);

      expect(prisma.branchMembership.delete).toHaveBeenCalled();
    });
  });
});