import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateStationDto, UpdateStationDto } from './dto/station.dto.js';
import { KitchenStation, StationType } from '@prisma/client-kitchen';

export interface StationResponse {
  id: string;
  branchId: string;
  name: string;
  type: StationType;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

@Injectable()
export class StationsService {
  constructor(private readonly prisma: PrismaService) {}

  private toResponse(station: KitchenStation): StationResponse {
    return {
      id: station.id,
      branchId: station.branchId,
      name: station.name,
      type: station.type,
      displayOrder: station.displayOrder,
      isActive: station.isActive,
      createdAt: station.createdAt.toISOString(),
      updatedAt: station.updatedAt.toISOString(),
    };
  }

  async findAll(
    branchId: string,
    page = 1,
    limit = 20,
    isActive?: boolean,
  ): Promise<{ data: StationResponse[]; meta: any }> {
    const skip = (page - 1) * limit;
    const where: any = { branchId };
    if (isActive !== undefined) where.isActive = isActive;

    const [stations, total] = await this.prisma.$transaction([
      this.prisma.kitchenStation.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.kitchenStation.count({ where }),
    ]);

    return {
      data: stations.map(this.toResponse),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string, branchId: string): Promise<StationResponse | null> {
    const station = await this.prisma.kitchenStation.findFirst({
      where: { id, branchId },
    });
    return station ? this.toResponse(station) : null;
  }

  async findByType(branchId: string, type: StationType): Promise<StationResponse[]> {
    const stations = await this.prisma.kitchenStation.findMany({
      where: { branchId, type, isActive: true },
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
    });
    return stations.map(this.toResponse);
  }

  async create(branchId: string, dto: CreateStationDto): Promise<StationResponse> {
    // Check for duplicate name in branch
    const existing = await this.prisma.kitchenStation.findFirst({
      where: { branchId, name: dto.name },
    });
    if (existing) {
      throw new BadRequestException('Station with this name already exists in this branch');
    }

    const station = await this.prisma.kitchenStation.create({
      data: {
        branchId,
        name: dto.name,
        type: dto.type ?? StationType.GENERAL,
        displayOrder: dto.displayOrder ?? 0,
      },
    });

    return this.toResponse(station);
  }

  async update(id: string, branchId: string, dto: UpdateStationDto): Promise<StationResponse> {
    const station = await this.prisma.kitchenStation.findFirst({
      where: { id, branchId },
    });
    if (!station) {
      throw new NotFoundException('Station not found');
    }

    // Check for duplicate name if name is being changed
    if (dto.name && dto.name !== station.name) {
      const existing = await this.prisma.kitchenStation.findFirst({
        where: { branchId, name: dto.name },
      });
      if (existing) {
        throw new BadRequestException('Station with this name already exists in this branch');
      }
    }

    const updated = await this.prisma.kitchenStation.update({
      where: { id },
      data: {
        name: dto.name,
        type: dto.type,
        displayOrder: dto.displayOrder,
        isActive: dto.isActive,
      },
    });

    return this.toResponse(updated);
  }

  async delete(id: string, branchId: string): Promise<void> {
    const station = await this.prisma.kitchenStation.findFirst({
      where: { id, branchId },
      include: { ticketItems: true },
    });
    if (!station) {
      throw new NotFoundException('Station not found');
    }

    if (station.ticketItems.length > 0) {
      throw new BadRequestException('Cannot delete station with assigned ticket items');
    }

    await this.prisma.kitchenStation.delete({ where: { id } });
  }

  // Method to get or create default stations for a branch
  async ensureDefaultStations(branchId: string): Promise<StationResponse[]> {
    const defaults: { name: string; type: StationType; displayOrder: number }[] = [
      { name: 'Grill', type: StationType.GRILL, displayOrder: 10 },
      { name: 'Fryer', type: StationType.FRYER, displayOrder: 20 },
      { name: 'Salad', type: StationType.SALAD, displayOrder: 30 },
      { name: 'Dessert', type: StationType.DESSERT, displayOrder: 40 },
      { name: 'Drinks', type: StationType.DRINKS, displayOrder: 50 },
      { name: 'Prep', type: StationType.PREP, displayOrder: 60 },
    ];

    const results: StationResponse[] = [];
    for (const def of defaults) {
      const existing = await this.prisma.kitchenStation.findFirst({
        where: { branchId, name: def.name },
      });
      if (!existing) {
        const created = await this.prisma.kitchenStation.create({
          data: { branchId, ...def },
        });
        results.push(this.toResponse(created));
      } else {
        results.push(this.toResponse(existing));
      }
    }

    return results;
  }
}