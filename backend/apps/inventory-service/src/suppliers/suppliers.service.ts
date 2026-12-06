import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateSupplierDto } from './dto/create-supplier.dto.js';
import { UpdateSupplierDto } from './dto/update-supplier.dto.js';

export interface SupplierResponse {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<SupplierResponse[]> {
    const suppliers = await this.prisma.supplier.findMany({
      orderBy: { name: 'asc' },
    });
    return suppliers.map((s) => this.toResponse(s));
  }

  async findOne(id: string): Promise<SupplierResponse> {
    const supplier = await this.prisma.supplier.findUnique({
      where: { id },
    });
    if (!supplier) throw new NotFoundException('Supplier not found');
    return this.toResponse(supplier);
  }

  async create(dto: CreateSupplierDto): Promise<SupplierResponse> {
    try {
      const supplier = await this.prisma.supplier.create({
        data: {
          name: dto.name.trim(),
          contactName: dto.contactName?.trim() || null,
          phone: dto.phone?.trim() || null,
          email: dto.email?.trim() || null,
          address: dto.address?.trim() || null,
          isActive: true,
        },
      });
      return this.toResponse(supplier);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A supplier with this name already exists');
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateSupplierDto): Promise<SupplierResponse> {
    const existing = await this.prisma.supplier.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Supplier not found');

    try {
      const updated = await this.prisma.supplier.update({
        where: { id },
        data: {
          ...(dto.name && { name: dto.name.trim() }),
          ...(dto.contactName !== undefined && { contactName: dto.contactName.trim() || null }),
          ...(dto.phone !== undefined && { phone: dto.phone.trim() || null }),
          ...(dto.email !== undefined && { email: dto.email.trim() || null }),
          ...(dto.address !== undefined && { address: dto.address.trim() || null }),
        },
      });
      return this.toResponse(updated);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A supplier with this name already exists');
      }
      throw error;
    }
  }

  async delete(id: string): Promise<void> {
    const existing = await this.prisma.supplier.findUnique({
      where: { id },
      include: { purchaseOrders: true },
    });
    if (!existing) throw new NotFoundException('Supplier not found');
    if (existing.purchaseOrders.length > 0) {
      throw new BadRequestException(
        'Cannot delete supplier because it has associated purchase orders',
      );
    }
    await this.prisma.supplier.delete({ where: { id } });
  }

  private toResponse(supplier: any): SupplierResponse {
    return {
      id: supplier.id,
      name: supplier.name,
      contactName: supplier.contactName,
      phone: supplier.phone,
      email: supplier.email,
      address: supplier.address,
      isActive: supplier.isActive,
      createdAt: supplier.createdAt.toISOString(),
      updatedAt: supplier.updatedAt.toISOString(),
    };
  }
}
﻿
