import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { isPrismaError } from '../common/prisma-errors.js';
import { CreateBranchDto } from './dto/create-branch.dto.js';
import { UpdateBranchDto } from './dto/update-branch.dto.js';
import { toBranchResponse } from './dto/branch-response.js';

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: TransactionalOutbox,
  ) {}

  async create(dto: CreateBranchDto, actorId: string) {
    try {
      const branch = await this.prisma.$transaction(async (tx) => {
        const created = await tx.branch.create({
          data: {
            name: dto.name,
            address: dto.address,
            phone: dto.phone,
            isActive: true,
          },
        });

        await tx.branchSettings.create({
          data: {
            branchId: created.id,
            taxRate: 15,
            deliveryFee: 50,
          },
        });

        return created;
      });

      await this.outbox.save({
        type: EVENT_NAMES.BRANCH_CREATED,
        version: 1,
        data: {
          branchId: branch.id,
          name: branch.name,
          address: branch.address,
          phone: branch.phone,
          isActive: branch.isActive,
        },
        occurredAt: new Date().toISOString(),
        correlationId: actorId,
        branchId: branch.id,
      });

      return toBranchResponse(branch);
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException('A branch with this name already exists');
      }
      throw error;
    }
  }

  async findAll(page = 1, limit = 20, isActive?: boolean) {
    const skip = (page - 1) * limit;
    const where: any = {};
    if (isActive !== undefined) where.isActive = isActive;

    const [branches, total] = await this.prisma.$transaction([
      this.prisma.branch.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { settings: true },
      }),
      this.prisma.branch.count({ where }),
    ]);

    return {
      data: branches.map((b) => toBranchResponse(b)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: string) {
    const branch = await this.prisma.branch.findUnique({
      where: { id },
      include: { settings: true },
    });
    if (!branch) throw new NotFoundException('Branch not found');
    return toBranchResponse(branch);
  }

  async update(id: string, dto: UpdateBranchDto, actorId: string) {
    const existing = await this.prisma.branch.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Branch not found');

    try {
      const branch = await this.prisma.branch.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.address !== undefined && { address: dto.address }),
          ...(dto.phone !== undefined && { phone: dto.phone }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        },
        include: { settings: true },
      });

      await this.outbox.save({
        type: EVENT_NAMES.BRANCH_UPDATED,
        version: 1,
        data: {
          branchId: branch.id,
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.address !== undefined && { address: dto.address }),
          ...(dto.phone !== undefined && { phone: dto.phone }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        },
        occurredAt: new Date().toISOString(),
        correlationId: actorId,
        branchId: branch.id,
      });

      return toBranchResponse(branch);
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new ConflictException('A branch with this name already exists');
      }
      throw error;
    }
  }

  async activate(id: string, actorId: string) {
    return this.setActive(id, true, actorId);
  }

  async deactivate(id: string, actorId: string) {
    return this.setActive(id, false, actorId);
  }

  private async setActive(id: string, isActive: boolean, actorId: string) {
    const existing = await this.prisma.branch.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Branch not found');

    const branch = await this.prisma.branch.update({
      where: { id },
      data: { isActive },
      include: { settings: true },
    });

    await this.outbox.save({
      type: EVENT_NAMES.BRANCH_UPDATED,
      version: 1,
      data: { branchId: branch.id, isActive },
      occurredAt: new Date().toISOString(),
      correlationId: actorId,
      branchId: branch.id,
    });

    return toBranchResponse(branch);
  }
}