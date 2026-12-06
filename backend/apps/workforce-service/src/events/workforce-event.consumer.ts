import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MessagingService } from '@app/messaging/messaging.service.js';
import { EmployeesService } from '../employees/employees.service.js';
import { ShiftsService } from '../shifts/shifts.service.js';
import { AttendanceService } from '../attendance/attendance.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EVENT_NAMES } from '@app/contracts/events.js';
import { TransactionalOutbox } from '@app/messaging/transactional-outbox.js';

interface UserRegisteredData {
  userId: string;
  email: string;
  fullName: string;
  globalRole: string;
  branchMemberships: Array<{ branchId: string; role: string; isDefault: boolean }>;
}

interface UserUpdatedData {
  userId: string;
  email?: string;
  fullName?: string;
  phone?: string;
  avatarUrl?: string;
}

interface UserDisabledData {
  userId: string;
  disabledBy: string;
  disabledAt: string;
}

@Injectable()
export class WorkforceEventConsumer implements OnModuleInit {
  private readonly logger = new Logger(WorkforceEventConsumer.name);

  constructor(
    private readonly messaging: MessagingService,
    private readonly employeesService: EmployeesService,
    private readonly shiftsService: ShiftsService,
    private readonly attendanceService: AttendanceService,
    private readonly prisma: PrismaService,
    private readonly transactionalOutbox: TransactionalOutbox,
  ) {}

  async onModuleInit(): Promise<void> {
    const exchange = 'workforce.events';

    // Consume user.registered from Identity Service
    await this.messaging.subscribe(
      exchange,
      'workforce-service-user-registered',
      EVENT_NAMES.USER_REGISTERED,
      async (event: any) => {
        this.logger.log(`Processing user.registered: ${event.id}`);
        await this.handleUserRegistered(event.data, event.correlationId, event.branchId);
      },
      'workforce-service',
    );

    // Consume user.updated from Identity Service
    await this.messaging.subscribe(
      exchange,
      'workforce-service-user-updated',
      EVENT_NAMES.USER_UPDATED,
      async (event: any) => {
        this.logger.log(`Processing user.updated: ${event.id}`);
        await this.handleUserUpdated(event.data, event.correlationId, event.branchId);
      },
      'workforce-service',
    );

    // Consume user.disabled from Identity Service
    await this.messaging.subscribe(
      exchange,
      'workforce-service-user-disabled',
      EVENT_NAMES.USER_DISABLED,
      async (event: any) => {
        this.logger.log(`Processing user.disabled: ${event.id}`);
        await this.handleUserDisabled(event.data, event.correlationId, event.branchId);
      },
      'workforce-service',
    );
  }

  private async handleUserRegistered(
    data: UserRegisteredData,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    // If user has branch memberships with staff roles, create employee records
    const staffRoles = ['BRANCH_MANAGER', 'CASHIER', 'WAITER', 'CHEF', 'INVENTORY_CLERK'];
    
    for (const membership of data.branchMemberships) {
      if (staffRoles.includes(membership.role)) {
        // Check if employee already exists
        const existing = await this.employeesService.findByUserId(data.userId);
        if (!existing) {
          // Generate employee code
          const count = await this.prisma.employee.count({ where: { branchId: membership.branchId } });
          const employeeCode = `EMP-${membership.branchId.slice(-4).toUpperCase()}-${String(count + 1).padStart(4, '0')}`;

          await this.employeesService.create({
            userId: data.userId,
            employeeCode,
            branchId: membership.branchId,
            position: this.roleToPosition(membership.role),
            hireDate: new Date().toISOString().split('T')[0],
            isActive: true,
          });

          // Publish workforce.employee-created event
          await this.publishEmployeeCreated(data.userId, membership.branchId, correlationId);
        }
      }
    }
  }

  private async handleUserUpdated(
    data: UserUpdatedData,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    // Find employee by userId and update if needed
    const employee = await this.employeesService.findByUserId(data.userId);
    if (employee) {
      // Could update employee info based on user updates
      // For now, just log
      this.logger.log(`User ${data.userId} updated, employee ${employee.id} notified`);
    }
  }

  private async handleUserDisabled(
    data: UserDisabledData,
    correlationId: string,
    branchId: string | null,
  ): Promise<void> {
    // Deactivate employee record when user is disabled
    const employee = await this.employeesService.findByUserId(data.userId);
    if (employee && employee.isActive) {
      await this.employeesService.deactivate(employee.id);
      this.logger.log(`Deactivated employee ${employee.id} due to user disable`);
    }
  }

  private roleToPosition(role: string): string {
    const roleMap: Record<string, string> = {
      BRANCH_MANAGER: 'Branch Manager',
      CASHIER: 'Cashier',
      WAITER: 'Waiter',
      CHEF: 'Chef',
      INVENTORY_CLERK: 'Inventory Clerk',
    };
    return roleMap[role] || 'Staff';
  }

  private async publishEmployeeCreated(userId: string, branchId: string, correlationId: string): Promise<void> {
    const employee = await this.employeesService.findByUserId(userId);
    if (!employee) return;

    const event = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      type: 'workforce.employee-created',
      version: 1,
      data: {
        employeeId: employee.id,
        userId,
        employeeCode: employee.employeeCode,
        branchId,
        position: employee.position,
        hireDate: employee.hireDate,
      },
      occurredAt: new Date().toISOString(),
      correlationId,
      branchId,
    };

    await this.transactionalOutbox.save(event);
  }

  // Methods to be called by services to publish events
  async publishShiftAssigned(employeeId: string, shiftId: string, date: string, correlationId: string, branchId: string): Promise<void> {
    const employee = await this.employeesService.findById(employeeId);
    const shift = await this.shiftsService.findShiftById(shiftId);
    if (!employee || !shift) return;

    const event = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      type: 'workforce.shift-assigned',
      version: 1,
      data: {
        employeeId,
        employeeCode: employee.employeeCode,
        shiftId,
        shiftName: shift.name,
        date,
        branchId,
      },
      occurredAt: new Date().toISOString(),
      correlationId,
      branchId,
    };

    await this.transactionalOutbox.save(event);
  }

  async publishAttendanceRecorded(entryId: string, employeeId: string, type: string, correlationId: string, branchId: string): Promise<void> {
    const employee = await this.employeesService.findById(employeeId);
    if (!employee) return;

    const event = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      type: 'workforce.attendance-recorded',
      version: 1,
      data: {
        entryId,
        employeeId,
        employeeCode: employee.employeeCode,
        type, // CLOCK_IN or CLOCK_OUT
        branchId,
      },
      occurredAt: new Date().toISOString(),
      correlationId,
      branchId,
    };

    await this.transactionalOutbox.save(event);
  }
}