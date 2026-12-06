import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client-engagement';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  CreateLoyaltyAccountDto,
  UpdateLoyaltyAccountDto,
  LoyaltyAccountQueryDto,
  CreateLoyaltyTransactionDto,
  LoyaltyTransactionQueryDto,
  LoyaltyAccountResponse,
  LoyaltyTransactionResponse,
} from './dto/loyalty.dto.js';

@Injectable()
export class LoyaltyService {
  constructor(private readonly prisma: PrismaService) {}

  private toAccountResponse(account: any): LoyaltyAccountResponse {
    return {
      id: account.id,
      userId: account.userId,
      branchId: account.branchId,
      pointsBalance: account.pointsBalance,
      tier: account.tier ?? undefined,
      isActive: account.isActive,
      createdAt: account.createdAt.toISOString(),
      updatedAt: account.updatedAt.toISOString(),
    };
  }

  private toTransactionResponse(transaction: any): LoyaltyTransactionResponse {
    return {
      id: transaction.id,
      loyaltyAccountId: transaction.loyaltyAccountId,
      branchId: transaction.branchId,
      orderId: transaction.orderId ?? undefined,
      type: transaction.type,
      points: transaction.points,
      description: transaction.description,
      referenceId: transaction.referenceId ?? undefined,
      createdAt: transaction.createdAt.toISOString(),
    };
  }

  async createAccount(dto: CreateLoyaltyAccountDto): Promise<LoyaltyAccountResponse> {
    // Check if user already has a loyalty account for this branch
    const existing = await this.prisma.loyaltyAccount.findUnique({
      where: { userId_branchId: { userId: dto.userId, branchId: dto.branchId } },
    });
    if (existing) {
      throw new BadRequestException('Loyalty account already exists for this user and branch');
    }

    const account = await this.prisma.loyaltyAccount.create({
      data: {
        userId: dto.userId,
        branchId: dto.branchId,
        pointsBalance: dto.pointsBalance ?? 0,
        tier: dto.tier,
        isActive: true,
      },
    });

    return this.toAccountResponse(account);
  }

  async findAll(query: LoyaltyAccountQueryDto): Promise<{ data: LoyaltyAccountResponse[]; meta: any }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.LoyaltyAccountWhereInput = {};

    if (query.branchId) where.branchId = query.branchId;
    if (query.userId) where.userId = query.userId;
    if (query.isActive !== undefined) where.isActive = query.isActive;
    if (query.search) {
      where.tier = { contains: query.search, mode: 'insensitive' };
    }

    const [accounts, total] = await this.prisma.$transaction([
      this.prisma.loyaltyAccount.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.loyaltyAccount.count({ where }),
    ]);

    return {
      data: accounts.map(this.toAccountResponse),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string): Promise<LoyaltyAccountResponse | null> {
    const account = await this.prisma.loyaltyAccount.findUnique({ where: { id } });
    return account ? this.toAccountResponse(account) : null;
  }

  async findByUserId(userId: string, branchId?: string): Promise<LoyaltyAccountResponse | null> {
    const where: Prisma.LoyaltyAccountWhereInput = { userId };
    if (branchId) where.branchId = branchId;
    
    const account = await this.prisma.loyaltyAccount.findFirst({ where });
    return account ? this.toAccountResponse(account) : null;
  }

  async update(id: string, dto: UpdateLoyaltyAccountDto): Promise<LoyaltyAccountResponse> {
    const account = await this.prisma.loyaltyAccount.findUnique({ where: { id } });
    if (!account) {
      throw new NotFoundException('Loyalty account not found');
    }

    const updated = await this.prisma.loyaltyAccount.update({
      where: { id },
      data: {
        tier: dto.tier,
        isActive: dto.isActive,
      },
    });

    return this.toAccountResponse(updated);
  }

  async createTransaction(dto: CreateLoyaltyTransactionDto, tx?: any): Promise<LoyaltyTransactionResponse> {
    const client = tx ?? this.prisma;

    // Verify loyalty account exists and is active
    const account = await client.loyaltyAccount.findUnique({
      where: { id: dto.loyaltyAccountId },
    });
    if (!account) {
      throw new NotFoundException('Loyalty account not found');
    }
    if (!account.isActive) {
      throw new BadRequestException('Loyalty account is inactive');
    }

    // Check for duplicate reference (idempotency)
    if (dto.referenceId) {
      const existing = await client.loyaltyTransaction.findUnique({
        where: { referenceId_type: { referenceId: dto.referenceId, type: dto.type } },
      });
      if (existing) {
        throw new BadRequestException('Transaction with this reference already exists');
      }
    }

    // Calculate new balance and validate
    const newBalance = account.pointsBalance + dto.points;
    if (newBalance < 0) {
      throw new BadRequestException('Insufficient points balance');
    }

    // Create transaction and update balance in a transaction
    const [transaction] = await client.$transaction([
      client.loyaltyTransaction.create({
        data: {
          loyaltyAccountId: dto.loyaltyAccountId,
          branchId: dto.branchId,
          orderId: dto.orderId,
          type: dto.type,
          points: dto.points,
          description: dto.description,
          referenceId: dto.referenceId,
        },
      }),
      client.loyaltyAccount.update({
        where: { id: dto.loyaltyAccountId },
        data: { pointsBalance: newBalance },
      }),
    ]);

    return this.toTransactionResponse(transaction);
  }

  async findTransactions(query: LoyaltyTransactionQueryDto): Promise<{ data: LoyaltyTransactionResponse[]; meta: any }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.LoyaltyTransactionWhereInput = {};

    if (query.loyaltyAccountId) where.loyaltyAccountId = query.loyaltyAccountId;
    if (query.branchId) where.branchId = query.branchId;
    if (query.orderId) where.orderId = query.orderId;
    if (query.type) where.type = query.type;
    if (query.startDate || query.endDate) {
      where.createdAt = {};
      if (query.startDate) where.createdAt.gte = new Date(query.startDate);
      if (query.endDate) where.createdAt.lte = new Date(query.endDate);
    }

    const [transactions, total] = await this.prisma.$transaction([
      this.prisma.loyaltyTransaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.loyaltyTransaction.count({ where }),
    ]);

    return {
      data: transactions.map(this.toTransactionResponse),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async getAccountBalance(userId: string, branchId: string): Promise<{ pointsBalance: number; tier?: string } | null> {
    const account = await this.findByUserId(userId, branchId);
    if (!account) return null;
    return { pointsBalance: account.pointsBalance, tier: account.tier };
  }

  // Method to be called by event consumer for order.completed
  async awardPointsForOrder(
    userId: string,
    branchId: string,
    orderId: string,
    orderTotal: number,
    correlationId: string,
  ): Promise<{ account: LoyaltyAccountResponse; transaction: LoyaltyTransactionResponse } | null> {
    // Points earning ratio: 1 point per $1 spent (standard rule, can be configured later)
    const pointsEarned = Math.floor(orderTotal);
    
    if (pointsEarned <= 0) return null;

    // Get or create loyalty account
    let account = await this.findByUserId(userId, branchId);
    if (!account) {
      const newAccount = await this.createAccount({ userId, branchId });
      account = newAccount;
    }

    // Create transaction with idempotency key
    const transaction = await this.createTransaction({
      loyaltyAccountId: account.id,
      branchId,
      orderId,
      type: 'EARNED',
      points: pointsEarned,
      description: `Points earned from order ${orderId}`,
      referenceId: `order-${orderId}-earned`,
    });

    // Fetch updated account
    const updatedAccount = await this.findById(account.id);
    
    return { account: updatedAccount!, transaction };
  }

  // Method to be called by event consumer for order.cancelled
  async handleOrderCancelled(orderId: string): Promise<void> {
    // Find and reverse any EARNED transactions for this order
    const transactions = await this.prisma.loyaltyTransaction.findMany({
      where: { orderId, type: 'EARNED' },
    });

    for (const tx of transactions) {
      // Check if already reversed
      const reversed = await this.prisma.loyaltyTransaction.findUnique({
        where: { referenceId_type: { referenceId: `order-${orderId}-cancelled`, type: 'REDEEMED' } },
      });
      if (reversed) continue;

      await this.createTransaction({
        loyaltyAccountId: tx.loyaltyAccountId,
        branchId: tx.branchId,
        orderId: tx.orderId!,
        type: 'REDEEMED',
        points: -tx.points,
        description: `Points reversed due to order cancellation ${orderId}`,
        referenceId: `order-${orderId}-cancelled`,
      });
    }
  }
}