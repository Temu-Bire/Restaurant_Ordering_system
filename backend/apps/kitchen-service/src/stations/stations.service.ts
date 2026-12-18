import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { KitchenStation, StationType } from '@prisma/client-kitchen';

export interface StationResponse {
  id: string;
  name: string;
  type: StationType;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

@Injectable()
export class StationsService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.ensureDefaultStations();
    } catch {
      // Database might not be reachable yet during boot; ticket creation
      // retries ensureDefaultStations on demand.
    }
  }

  private toResponse(station: KitchenStation): StationResponse {
    return {
      id: station.id,
      name: station.name,
      type: station.type,
      displayOrder: station.displayOrder,
      isActive: station.isActive,
      createdAt: station.createdAt.toISOString(),
      updatedAt: station.updatedAt.toISOString(),
    };
  }

  async findAll(
    page = 1,
    limit = 20,
    isActive?: boolean,
  ): Promise<{ data: StationResponse[]; meta: any }> {
    const skip = (page - 1) * limit;
    const where: any = {};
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
      data: stations.map((s) => this.toResponse(s)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string): Promise<StationResponse | null> {
    const station = await this.prisma.kitchenStation.findFirst({
      where: { id },
    });
    return station ? this.toResponse(station) : null;
  }

  async findByType(type: StationType): Promise<StationResponse[]> {
    const stations = await this.prisma.kitchenStation.findMany({
      where: { type, isActive: true },
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
    });
    return stations.map((s) => this.toResponse(s));
  }

  async ensureDefaultStations(): Promise<StationResponse[]> {
    const defaults: { name: string; type: StationType; displayOrder: number }[] = [
      { name: 'Grill', type: StationType.GRILL, displayOrder: 10 },
      { name: 'Fryer', type: StationType.FRYER, displayOrder: 20 },
      { name: 'Salad', type: StationType.SALAD, displayOrder: 30 },
      { name: 'Dessert', type: StationType.DESSERT, displayOrder: 40 },
      { name: 'Drinks', type: StationType.DRINKS, displayOrder: 50 },
      { name: 'Prep', type: StationType.PREP, displayOrder: 60 },
      { name: 'General', type: StationType.GENERAL, displayOrder: 70 },
    ];

    const results: StationResponse[] = [];
    for (const def of defaults) {
      const existing = await this.prisma.kitchenStation.findFirst({
        where: { name: def.name },
      });
      if (!existing) {
        const created = await this.prisma.kitchenStation.create({
          data: { ...def },
        });
        results.push(this.toResponse(created));
      } else {
        results.push(this.toResponse(existing));
      }
    }

    return results;
  }
}