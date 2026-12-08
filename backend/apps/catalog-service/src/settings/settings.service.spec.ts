import { vi, type Mock } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { SettingsService } from './settings.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client-catalog';

const mockPrisma = {
  settings: {
    upsert: vi.fn(),
    update: vi.fn(),
  },
  branchSettings: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
    update: vi.fn(),
  },
  branch: {
    findUnique: vi.fn(),
  },
};

const mockOutbox = {
  save: vi.fn(async () => 'outbox-id-123'),
};

describe('SettingsService', () => {
  let service: SettingsService;
  let prisma: typeof mockPrisma;

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettingsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: TransactionalOutbox, useValue: mockOutbox },
      ],
    }).compile();

    service = module.get(SettingsService);
    prisma = module.get(PrismaService);
  });

  describe('get', () => {
    it('should return global settings', async () => {
      mockPrisma.settings.upsert.mockResolvedValue({
        id: 'default',
        name: 'Arif Food',
        phone: '+251 11 XXX XXXX',
        address: 'Bole, Addis Ababa',
        currency: 'ETB',
        taxRate: new Prisma.Decimal(15),
        dineInEnabled: true,
        takeawayEnabled: true,
        deliveryEnabled: true,
        deliveryFee: new Prisma.Decimal(50),
        cashEnabled: false,
        cardEnabled: false,
        mobileEnabled: true,
        lowStockMinimum: new Prisma.Decimal(5),
      });

      const result = await service.get('admin-1');
      expect(result.name).toBe('Arif Food');
      expect(result.currency).toBe('ETB');
    });
  });

  describe('update', () => {
    it('should update global settings', async () => {
      mockPrisma.settings.upsert.mockResolvedValue({
        id: 'default',
      });
      mockPrisma.settings.update.mockResolvedValue({
        id: 'default',
        name: 'Updated',
        phone: '+251 11 XXX XXXX',
        address: 'Bole, Addis Ababa',
        currency: 'ETB',
        taxRate: new Prisma.Decimal(15),
        dineInEnabled: true,
        takeawayEnabled: true,
        deliveryEnabled: true,
        deliveryFee: new Prisma.Decimal(50),
        cashEnabled: false,
        cardEnabled: false,
        mobileEnabled: true,
        lowStockMinimum: new Prisma.Decimal(5),
      });

      const result = await service.update(
        { name: 'Updated', orderTypes: ['DINE_IN', 'TAKEAWAY'] },
        'admin-1',
      );
      expect(result.name).toBe('Updated');
      expect(mockOutbox.save).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'settings.changed' }),
      );
    });

    it('should throw BadRequestException for empty orderTypes', async () => {
      await expect(
        service.update({ orderTypes: [] } as any, 'admin-1'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('branch settings', () => {
    it('should get branch settings', async () => {
      mockPrisma.branchSettings.findUnique.mockResolvedValue({
        id: 'bs1',
        branchId: 'b1',
        taxRate: new Prisma.Decimal(15),
        deliveryFee: new Prisma.Decimal(50),
        cashEnabled: false,
        cardEnabled: false,
        mobileEnabled: true,
        updatedAt: new Date(),
      });

      const result = await service.getBranchSettings('b1');
      expect(result.branchId).toBe('b1');
    });

    it('should throw NotFoundException for missing branch settings', async () => {
      mockPrisma.branchSettings.findUnique.mockResolvedValue(null);
      await expect(service.getBranchSettings('missing')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should update branch settings', async () => {
      mockPrisma.branch.findUnique.mockResolvedValue({ id: 'b1' });
      mockPrisma.branchSettings.upsert.mockResolvedValue({ id: 'bs1' });
      mockPrisma.branchSettings.update.mockResolvedValue({
        id: 'bs1',
        branchId: 'b1',
        taxRate: new Prisma.Decimal(18),
        deliveryFee: new Prisma.Decimal(50),
        cashEnabled: false,
        cardEnabled: false,
        mobileEnabled: true,
        updatedAt: new Date(),
      });

      const result = await service.updateBranchSettings(
        'b1',
        { taxRate: 18 },
        'admin-1',
      );
      expect(result.taxRate).toBe(18);
      expect(mockOutbox.save).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'settings.changed', branchId: 'b1' }),
      );
    });

    it('should throw NotFoundException for missing branch', async () => {
      mockPrisma.branch.findUnique.mockResolvedValue(null);
      await expect(
        service.updateBranchSettings('missing', {}, 'admin-1'),
      ).rejects.toThrow(NotFoundException);
    });
  });
});