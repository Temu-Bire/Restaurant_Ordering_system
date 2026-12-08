import { vi, type Mock } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { CategoriesService } from './categories.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client-catalog';

const mockPrisma = {
  category: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    findMany: vi.fn(),
  },
};

describe('CategoriesService', () => {
  let service: CategoriesService;
  let prisma: typeof mockPrisma;

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategoriesService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get(CategoriesService);
    prisma = module.get(PrismaService);
  });

  describe('findAll', () => {
    it('should return categories ordered by orderIndex', async () => {
      mockPrisma.category.findMany.mockResolvedValue([
        { id: 'c1', name: 'Drinks', orderIndex: 0, isActive: true },
        { id: 'c2', name: 'Food', orderIndex: 1, isActive: true },
      ]);

      const result = await service.findAll();
      expect(result).toHaveLength(2);
      expect(result[0].name).toBe('Drinks');
    });
  });

  describe('create', () => {
    const dto = { name: 'Pizza', orderIndex: 1 };
    const actorId = 'admin-1';

    it('should create a category', async () => {
      mockPrisma.category.findFirst.mockResolvedValue(null);
      mockPrisma.category.create.mockResolvedValue({
        id: 'c1',
        name: 'Pizza',
        orderIndex: 1,
        isActive: true,
      });

      const result = await service.create(dto, actorId);
      expect(result.name).toBe('Pizza');
    });

    it('should throw ConflictException for duplicate name', async () => {
      mockPrisma.category.findFirst.mockResolvedValue({
        id: 'existing',
        name: 'Pizza',
      });

      await expect(service.create(dto, actorId)).rejects.toThrow(
        ConflictException,
      );
    });

    it('should treat names case-insensitively', async () => {
      mockPrisma.category.findFirst.mockResolvedValue({
        id: 'existing',
        name: 'PIZZA',
      });

      await expect(service.create({ ...dto, name: 'pizza' }, actorId)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('update', () => {
    it('should update a category', async () => {
      mockPrisma.category.findUnique.mockResolvedValue({
        id: 'c1',
        name: 'Pizza',
      });
      mockPrisma.category.findFirst.mockResolvedValue(null);
      mockPrisma.category.update.mockResolvedValue({
        id: 'c1',
        name: 'Pasta',
        orderIndex: 2,
        isActive: true,
      });

      const result = await service.update('c1', { name: 'Pasta' }, actorId());
      expect(result.name).toBe('Pasta');
    });

    it('should throw NotFoundException for missing category', async () => {
      mockPrisma.category.findUnique.mockResolvedValue(null);
      await expect(service.update('missing', { name: 'X' }, actorId())).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('remove', () => {
    it('should delete a category with no foods', async () => {
      mockPrisma.category.findUnique.mockResolvedValue({
        id: 'c1',
        name: 'Empty',
        foods: [],
      });
      mockPrisma.category.delete.mockResolvedValue({});

      await service.remove('c1', actorId());
      expect(mockPrisma.category.delete).toHaveBeenCalledWith({ where: { id: 'c1' } });
    });

    it('should throw ConflictException if category has foods', async () => {
      mockPrisma.category.findUnique.mockResolvedValue({
        id: 'c1',
        name: 'Has Foods',
        foods: [{ id: 'f1' }],
      });

      await expect(service.remove('c1', actorId())).rejects.toThrow(
        ConflictException,
      );
    });
  });
});

function actorId() {
  return 'admin-1';
}