import { vi, type Mock } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { MenuService } from './menu.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { IMAGE_STORAGE } from '../image/image-storage.interface.js';
import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client-catalog';

const mockPrisma = {
  food: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
  branchFoodOverride: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    upsert: vi.fn(),
  },
  branch: {
    findUnique: vi.fn(),
  },
  $transaction: vi.fn(async (arg: any) => {
    if (typeof arg === 'function') return arg(mockPrisma);
    return Promise.all(arg);
  }),
};

const mockOutbox = {
  save: vi.fn(async () => 'outbox-id-123'),
};

const mockImageStorage = {
  upload: vi.fn(async () => '/uploads/menu/abc.png'),
  delete: vi.fn(async () => undefined),
};

const mockConfig = {
  get: vi.fn((key: string) => {
    if (key === 'appUrl') return 'http://localhost:3002';
    return undefined;
  }),
};

describe('MenuService', () => {
  let service: MenuService;
  let prisma: typeof mockPrisma;

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MenuService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: TransactionalOutbox, useValue: mockOutbox },
        { provide: IMAGE_STORAGE, useValue: mockImageStorage },
        { provide: ConfigService, useValue: mockConfig },
      ],
    }).compile();

    service = module.get(MenuService);
    prisma = module.get(PrismaService);
  });

  describe('findAll', () => {
    it('should return paginated menu items', async () => {
      mockPrisma.food.findMany.mockResolvedValue([
        { id: 'f1', name: 'Burger', price: new Prisma.Decimal(10), category: { id: 'c1', name: 'Food' } },
      ]);
      mockPrisma.food.count.mockResolvedValue(1);

      const result = await service.findAll({ page: 1, limit: 10 });
      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
    });

    it('should filter by categoryId', async () => {
      mockPrisma.food.findMany.mockResolvedValue([]);
      mockPrisma.food.count.mockResolvedValue(0);

      await service.findAll({ page: 1, limit: 10, categoryId: 'c1' });
      expect(mockPrisma.food.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { categoryId: 'c1' } }),
      );
    });

    it('should search by name', async () => {
      mockPrisma.food.findMany.mockResolvedValue([]);
      mockPrisma.food.count.mockResolvedValue(0);

      await service.findAll({ page: 1, limit: 10, search: 'burger' });
      expect(mockPrisma.food.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ OR: expect.any(Array) }) }),
      );
    });
  });

  describe('create', () => {
    const dto = {
      name: 'Burger',
      description: 'Tasty burger',
      price: 12.5,
      categoryId: 'c1',
    };
    const actorId = 'admin-1';

    it('should create a menu item', async () => {
      mockPrisma.food.create.mockResolvedValue({
        id: 'f1',
        name: 'Burger',
        price: new Prisma.Decimal(12.5),
        categoryId: 'c1',
        isAvailable: true,
        imagePath: null,
        category: { id: 'c1', name: 'Food' },
      });

      const result = await service.create(dto, actorId);
      expect(result.name).toBe('Burger');
      expect(mockOutbox.save).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'menu.item.created' }),
      );
    });

    it('should throw ConflictException for duplicate name', async () => {
      const error = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '7.10.1',
      });
      mockPrisma.food.create.mockRejectedValue(error);

      await expect(service.create(dto, actorId)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('update', () => {
    it('should update a menu item', async () => {
      mockPrisma.food.findUnique.mockResolvedValue({ id: 'f1', name: 'Old' });
      mockPrisma.food.update.mockResolvedValue({
        id: 'f1',
        name: 'New',
        price: new Prisma.Decimal(15),
        categoryId: 'c1',
        isAvailable: true,
        imagePath: null,
        category: { id: 'c1', name: 'Food' },
      });

      const result = await service.update('f1', { name: 'New' }, actorId());
      expect(result.name).toBe('New');
    });

    it('should throw NotFoundException for missing item', async () => {
      mockPrisma.food.findUnique.mockResolvedValue(null);
      await expect(service.update('missing', {}, actorId())).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('setManualAvailability', () => {
    it('should set manual availability', async () => {
      mockPrisma.food.findUnique.mockResolvedValue({
        id: 'f1',
        name: 'Item',
        price: new Prisma.Decimal(10),
        isAvailable: true,
        imagePath: null,
        categoryId: 'c1',
        category: { id: 'c1', name: 'Food' },
      });
      mockPrisma.branchFoodOverride.upsert.mockResolvedValue({
        id: 'o1',
        foodId: 'f1',
        branchId: 'b1',
        price: new Prisma.Decimal(10),
        isManuallyAvailable: false,
        isStockOut: true,
      });

      const result = await service.setManualAvailability('f1', 'b1', {
        isManuallyAvailable: false,
      }, actorId());

      expect(mockPrisma.branchFoodOverride.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: { isManuallyAvailable: false },
        }),
      );
    });
  });

  describe('handleStockItemOut', () => {
    it('should set isStockOut without changing manual availability', async () => {
      mockPrisma.branchFoodOverride.findUnique.mockResolvedValue({
        id: 'o1',
        foodId: 'f1',
        branchId: 'b1',
        isManuallyAvailable: true,
        isStockOut: false,
      });
      mockPrisma.branchFoodOverride.update.mockResolvedValue({});

      await service.handleStockItemOut({ ingredientId: 'f1', branchId: 'b1' });

      expect(mockPrisma.branchFoodOverride.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { isStockOut: true },
        }),
      );
    });

    it('should create override if none exists', async () => {
      mockPrisma.branchFoodOverride.findUnique.mockResolvedValue(null);
      mockPrisma.branchFoodOverride.create.mockResolvedValue({});

      await service.handleStockItemOut({ ingredientId: 'f1', branchId: 'b1' });

      expect(mockPrisma.branchFoodOverride.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ isStockOut: true }),
        }),
      );
    });
  });

  describe('handleStockItemRestored', () => {
    it('should clear isStockOut status', async () => {
      mockPrisma.branchFoodOverride.findUnique.mockResolvedValue({
        id: 'o1',
        foodId: 'f1',
        branchId: 'b1',
      });
      mockPrisma.branchFoodOverride.update.mockResolvedValue({});

      await service.handleStockItemRestored({ ingredientId: 'f1', branchId: 'b1' });

      expect(mockPrisma.branchFoodOverride.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { isStockOut: false },
        }),
      );
    });
  });

  describe('remove', () => {
    it('should delete a menu item', async () => {
      mockPrisma.food.findUnique.mockResolvedValue({
        id: 'f1',
        name: 'Item',
        imagePath: null,
      });
      mockPrisma.food.delete.mockResolvedValue({});

      await service.remove('f1', actorId());
      expect(mockPrisma.food.delete).toHaveBeenCalledWith({ where: { id: 'f1' } });
    });
  });
});

function actorId() {
  return 'admin-1';
}