import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AddressesService {
  private readonly logger = new Logger(AddressesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, data: any): Promise<any> {
    const address = await this.prisma.address.create({
      data: {
        userId,
        label: data.label,
        recipientName: data.recipientName,
        phone: data.phone,
        city: data.city,
        area: data.area,
        street: data.street,
        landmark: data.landmark,
        building: data.building,
        apartment: data.apartment,
        deliveryInstructions: data.deliveryInstructions,
        latitude: data.latitude,
        longitude: data.longitude,
        isDefault: data.isDefault ?? false,
      },
    });

    // If setting as default, unset other defaults
    if (data.isDefault) {
      await this.prisma.address.updateMany({
        where: { userId, id: { not: address.id } },
        data: { isDefault: false },
      });
    }

    this.logger.log(`Address created: ${address.id} for user ${userId}`);
    return address;
  }

  async list(userId: string): Promise<any[]> {
    return this.prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async findById(id: string, userId: string): Promise<any> {
    const address = await this.prisma.address.findFirst({
      where: { id, userId },
    });
    if (!address) {
      throw new NotFoundException('Address not found');
    }
    return address;
  }

  async update(id: string, userId: string, data: any): Promise<any> {
    const address = await this.prisma.address.findFirst({
      where: { id, userId },
    });
    if (!address) {
      throw new NotFoundException('Address not found');
    }

    const updated = await this.prisma.address.update({
      where: { id },
      data: {
        label: data.label ?? address.label,
        recipientName: data.recipientName ?? address.recipientName,
        phone: data.phone ?? address.phone,
        city: data.city ?? address.city,
        area: data.area ?? address.area,
        street: data.street ?? address.street,
        landmark: data.landmark,
        building: data.building,
        apartment: data.apartment,
        deliveryInstructions: data.deliveryInstructions,
        latitude: data.latitude,
        longitude: data.longitude,
        isDefault: data.isDefault ?? address.isDefault,
      },
    });

    if (data.isDefault) {
      await this.prisma.address.updateMany({
        where: { userId, id: { not: id } },
        data: { isDefault: false },
      });
    }

    return updated;
  }

  async setDefault(id: string, userId: string): Promise<any> {
    await this.prisma.address.updateMany({
      where: { userId },
      data: { isDefault: false },
    });

    return this.prisma.address.update({
      where: { id, userId },
      data: { isDefault: true },
    });
  }

  async remove(id: string, userId: string): Promise<void> {
    const address = await this.prisma.address.findFirst({
      where: { id, userId },
    });
    if (!address) {
      throw new NotFoundException('Address not found');
    }

    await this.prisma.address.delete({
      where: { id },
    });
  }
}
