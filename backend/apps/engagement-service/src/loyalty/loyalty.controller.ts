import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { LoyaltyService } from './loyalty.service.js';
import {
  CreateLoyaltyAccountDto,
  UpdateLoyaltyAccountDto,
  LoyaltyAccountQueryDto,
  CreateLoyaltyTransactionDto,
  LoyaltyTransactionQueryDto,
  LoyaltyAccountResponse,
  LoyaltyTransactionResponse,
} from './dto/loyalty.dto.js';

@ApiTags('Loyalty')
@ApiBearerAuth()
@Controller('loyalty')
export class LoyaltyController {
  constructor(private readonly loyaltyService: LoyaltyService) {}

  // Loyalty Account endpoints
  @Post('accounts')
  @ApiOperation({ summary: 'Create a loyalty account' })
  @ApiResponse({ status: 201, type: LoyaltyAccountResponse })
  @ApiResponse({ status: 400, description: 'Account already exists' })
  async createAccount(@Body() dto: CreateLoyaltyAccountDto): Promise<LoyaltyAccountResponse> {
    return this.loyaltyService.createAccount(dto);
  }

  @Get('accounts')
  @ApiOperation({ summary: 'List loyalty accounts' })
  @ApiResponse({ status: 200, description: 'Paginated list of loyalty accounts' })
  async findAllAccounts(@Query() query: LoyaltyAccountQueryDto): Promise<{ data: LoyaltyAccountResponse[]; meta: any }> {
    return this.loyaltyService.findAll(query);
  }

  @Get('accounts/me')
  @ApiOperation({ summary: 'Get my loyalty account' })
  @ApiResponse({ status: 200, type: LoyaltyAccountResponse })
  @ApiResponse({ status: 404, description: 'Account not found' })
  async findMyAccount(@Query('userId') userId: string, @Query('branchId') branchId: string): Promise<LoyaltyAccountResponse | null> {
    return this.loyaltyService.findByUserId(userId, branchId);
  }

  @Get('accounts/:id')
  @ApiOperation({ summary: 'Get loyalty account by ID' })
  @ApiResponse({ status: 200, type: LoyaltyAccountResponse })
  @ApiResponse({ status: 404, description: 'Account not found' })
  async findAccountById(@Param('id') id: string): Promise<LoyaltyAccountResponse | null> {
    return this.loyaltyService.findById(id);
  }

  @Patch('accounts/:id')
  @ApiOperation({ summary: 'Update loyalty account' })
  @ApiResponse({ status: 200, type: LoyaltyAccountResponse })
  @ApiResponse({ status: 404, description: 'Account not found' })
  async updateAccount(@Param('id') id: string, @Body() dto: UpdateLoyaltyAccountDto): Promise<LoyaltyAccountResponse> {
    return this.loyaltyService.update(id, dto);
  }

  // Loyalty Transaction endpoints
  @Post('transactions')
  @ApiOperation({ summary: 'Create a loyalty transaction (manual adjustment)' })
  @ApiResponse({ status: 201, type: LoyaltyTransactionResponse })
  @ApiResponse({ status: 400, description: 'Insufficient points or duplicate reference' })
  @ApiResponse({ status: 404, description: 'Account not found' })
  async createTransaction(@Body() dto: CreateLoyaltyTransactionDto): Promise<LoyaltyTransactionResponse> {
    return this.loyaltyService.createTransaction(dto);
  }

  @Get('transactions')
  @ApiOperation({ summary: 'List loyalty transactions' })
  @ApiResponse({ status: 200, description: 'Paginated list of loyalty transactions' })
  async findTransactions(@Query() query: LoyaltyTransactionQueryDto): Promise<{ data: LoyaltyTransactionResponse[]; meta: any }> {
    return this.loyaltyService.findTransactions(query);
  }

  @Get('balance')
  @ApiOperation({ summary: 'Get loyalty balance for user at branch' })
  @ApiResponse({ status: 200, description: 'Current points balance and tier' })
  async getBalance(@Query('userId') userId: string, @Query('branchId') branchId: string): Promise<{ pointsBalance: number; tier?: string } | null> {
    return this.loyaltyService.getAccountBalance(userId, branchId);
  }
}