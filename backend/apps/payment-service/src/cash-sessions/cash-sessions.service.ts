import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { OpenCashSessionDto, CloseCashSessionDto } from './dto/cash-session.dto.js';

export interface CashSessionResponse {
  id: string;
  branchId: string;
  openedById: string;
  closedById?: string | null;
  openedAt: string;
  closedAt?: string | null;
  openingFloat: number;
  closingFloat?: number | null;
  expectedCash?: number | null;
  actualCash?: number | null;
  variance?: number | null;
  status: string;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

@Injectable()
export class CashSessionsService {
  private readonly logger = new Logger(CashSessionsService.name);

  constructor(private readonly prisma: PrismaService) {}

  private toResponse(session: any): CashSessionResponse {
    return {
      id: session.id,
      branchId: session.branchId,
      openedById: session.openedById,
      closedById: session.closedById ?? undefined,
      openedAt: session.openedAt.toISOString(),
      closedAt: session.closedAt?.toISOString(),
      openingFloat: session.openingFloat.toNumber(),
      closingFloat: session.closingFloat?.toNumber() ?? undefined,
      expectedCash: session.expectedCash?.toNumber() ?? undefined,
      actualCash: session.actualCash?.toNumber() ?? undefined,
      variance: session.variance?.toNumber() ?? undefined,
      status: session.status,
      notes: session.notes ?? undefined,
      createdAt: session.createdAt.toISOString(),
      updatedAt: session.updatedAt.toISOString(),
    };
  }

  async findAll(
    page = 1,
    limit = 20,
    branchId?: string,
    status?: string,
  ): Promise<{ data: CashSessionResponse[]; meta: any }> {
    const skip = (page - 1) * limit;
    const where: any = {};

    if (branchId) where.branchId = branchId;
    if (status) where.status = status;

    const [sessions, total] = await this.prisma.$transaction([
      this.prisma.cashSession.findMany({
        where,
        skip,
        take: limit,
        orderBy: { openedAt: 'desc' },
      }),
      this.prisma.cashSession.count({ where }),
    ]);

    return {
      data: sessions.map(this.toResponse),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findByBranch(branchId: string): Promise<CashSessionResponse | null> {
    const session = await this.prisma.cashSession.findFirst({
      where: { branchId, status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
    });
    return session ? this.toResponse(session) : null;
  }

  async open(
    dto: OpenCashSessionDto,
    openedById: string,
    branchId: string,
  ): Promise<CashSessionResponse> {
    // Check if there's already an open session for this branch
    const existing = await this.prisma.cashSession.findFirst({
      where: { branchId, status: 'OPEN' },
    });
    if (existing) {
      throw new BadRequestException('There is already an open cash session for this branch');
    }

    const session = await this.prisma.cashSession.create({
      data: {
        branchId,
        openedById,
        openingFloat: new Prisma.Decimal(dto.openingFloat),
        status: 'OPEN',
        notes: dto.notes,
      },
    });

    return this.toResponse(session);
  }

  async close(
    id: string,
    dto: CloseCashSessionDto,
    closedById: string,
    branchId: string,
  ): Promise<CashSessionResponse> {
    const session = await this.prisma.cashSession.findUnique({
      where: { id },
    });

    if (!session) throw new NotFoundException('Cash session not found');
    if (session.branchId !== branchId) {
      throw new BadRequestException('Cash session does not belong to this branch');
    }
    if (session.status === 'CLOSED') {
      throw new BadRequestException('Cash session is already closed');
    }

    const payments = await this.prisma.payment.findMany({
      where: {
        branchId,
        createdAt: { gte: session.openedAt },
        method: 'CASH',
        status: 'PAID',
      },
    });

    const expectedCash = payments.reduce(
      (sum, p) => sum + p.amount.toNumber(),
      session.openingFloat.toNumber(),
    );

    const variance = dto.closingFloat - expectedCash;

    const closed = await this.prisma.cashSession.update({
      where: { id },
      data: {
        closedById,
        closedAt: new Date(),
        closingFloat: new Prisma.Decimal(dto.closingFloat),
        expectedCash: new Prisma.Decimal(expectedCash),
        actualCash: new Prisma.Decimal(dto.closingFloat),
        variance: new Prisma.Decimal(variance),
        status: 'CLOSED',
        notes: dto.notes,
      },
    });

    return this.toResponse(closed);
  }
}