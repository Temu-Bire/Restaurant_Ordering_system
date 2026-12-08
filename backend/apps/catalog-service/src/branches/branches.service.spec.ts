import { vi, type Mock } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { BranchesService } from './branches.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client-catalog';

const mockPrisma = {
  branch: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
  branchSettings: {
    create: vi.fn(),
    update: vi.fn(),
  },
  $transaction: vi.fn(async (arg: any) => {
    if (typeof arg === 'function') return arg(mockPrisma);
    return Promise.all(arg);
  }),
};

const mockOutbox = {
  save: vi.fn(async () => 'outbox-id-123'),
};

describe('BranchesService', () => {
  let service: BranchesService;
  let prisma: typeof mockPrisma;

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BranchesService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: TransactionalOutbox, useValue: mockOutbox },
      ],
    }).compile();

    service = module.get(BranchesService);
    prisma = module.get(PrismaService);
  });

  describe('create', () => {
    const dto = {
      name: 'Downtown Branch',
      address: '123 Main St',
      phone: '+251 11 123 4567',
    };
    const actorId = 'admin-1';

    it('should create a branch successfully', async () => {
      const createdBranch = {
        id: 'branch-1',
        name: 'Downtown Branch',
        address: '123 Main St',
        phone: '+251 11 123 4567',
        isActive: true,
        settings: {},
      };
      mockPrisma.branch.create.mockResolvedValue(createdBranch);

      const result = await service.create(dto, actorId);

      expect(result.name).toBe('Downtown Branch');
      expect(mockOutbox.save).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'branch.created' }),
      );
    });

    it('should throw ConflictException for duplicate branch name', async () => {
      const error = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '7.10.1',
      });
      mockPrisma.branch.create.mockRejectedValue(error);

      await expect(service.create(dto, actorId)).rejects.toThrow(ConflictException);
    });
  });

  describe('findAll', () => {
    it('should return paginated branches', async () => {
      mockPrisma.branch.findMany.mockResolvedValue([
        { id: 'b1', name: 'Branch 1', isActive: true, settings: {} },
      ]);
      mockPrisma.branch.count.mockResolvedValue(1);

      const result = await service.findAll(1, 10);

      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
      expect(result.meta.totalPages).toBe(1);
    });

    it('should filter by isActive', async () => {
      mockPrisma.branch.findMany.mockResolvedValue([]);
      mockPrisma.branch.count.mockResolvedValue(0);

      await service.findAll(1, 10, true);

      expect(mockPrisma.branch.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { isActive: true } }),
      );
    });
  });

  describe('findOne', () => {
    it('should return a branch by id', async () => {
      mockPrisma.branch.findUnique.mockResolvedValue({
        id: 'b1',
        name: 'Branch 1',
        isActive: true,
        settings: {},
      });

      const result = await service.findOne('b1');
      expect(result.id).toBe('b1');
    });

    it('should throw NotFoundException for missing branch', async () => {
      mockPrisma.branch.findUnique.mockResolvedValue(null);
      await expect(service.findOne('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('should update a branch', async () => {
      mockPrisma.branch.findUnique.mockResolvedValue({ id: 'b1', name: 'Old' });
      mockPrisma.branch.update.mockResolvedValue({
        id: 'b1',
        name: 'New',
        isActive: true,
        settings: {},
      });

      const result = await service.update('b1', { name: 'New' }, 'admin-1');
      expect(result.name).toBe('New');
    });

    it('should throw NotFoundException for missing branch', async () => {
      mockPrisma.branch.findUnique.mockResolvedValue(null);
      await expect(
        service.update('missing', { name: 'New' }, 'admin-1'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('activate/deactivate', () => {
    it('should activate a branch', async () => {
      mockPrisma.branch.findUnique.mockResolvedValue({
        id: 'b1',
        name: 'Branch',
        isActive: false,
      });
      mockPrisma.branch.update.mockResolvedValue({
        id: 'b1',
        name: 'Branch',
        isActive: true,
        settings: {},
      });

      const result = await service.activate('b1', 'admin-1');
      expect(result.isActive).toBe(true);
    });

    it('should deactivate a branch', async () => {
      mockPrisma.branch.findUnique.mockResolvedValue({
        id: 'b1',
        name: 'Branch',
        isActive: true,
      });
      mockPrisma.branch.update.mockResolvedValue({
        id: 'b1',
        name: 'Branch',
        isActive: false,
        settings: {},
      });

      const result = await service.deactivate('b1', 'admin-1');
      expect(result.isActive).toBe(false);
    });
  });
});

