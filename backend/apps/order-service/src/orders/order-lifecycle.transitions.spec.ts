import { describe, expect, it } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { OrderStatus } from '@prisma/client-order';
import {
  assertRoleCanTransition,
  ROLE_STATUS_TRANSITIONS,
} from './order-lifecycle.service.js';

describe('order status transition role matrix (FR-32)', () => {
  it('covers every order status', () => {
    expect(Object.keys(ROLE_STATUS_TRANSITIONS).sort()).toEqual(
      Object.values(OrderStatus).sort(),
    );
  });

  it('allows chefs only to prepare and mark ready', () => {
    expect(() => assertRoleCanTransition('CHEF', OrderStatus.PREPARING)).not.toThrow();
    expect(() => assertRoleCanTransition('CHEF', OrderStatus.READY)).not.toThrow();
    expect(() => assertRoleCanTransition('CHEF', OrderStatus.SERVED)).toThrow(ForbiddenException);
    expect(() => assertRoleCanTransition('CHEF', OrderStatus.CANCELLED)).toThrow(ForbiddenException);
    expect(() => assertRoleCanTransition('CHEF', OrderStatus.COMPLETED)).toThrow(ForbiddenException);
    expect(() => assertRoleCanTransition('CHEF', OrderStatus.CONFIRMED)).toThrow(ForbiddenException);
  });

  it('allows waiters to confirm, cancel and serve/handover, but not to prepare', () => {
    expect(() => assertRoleCanTransition('WAITER', OrderStatus.CONFIRMED)).not.toThrow();
    expect(() => assertRoleCanTransition('WAITER', OrderStatus.SERVED)).not.toThrow();
    expect(() => assertRoleCanTransition('WAITER', OrderStatus.PICKED_UP)).not.toThrow();
    expect(() => assertRoleCanTransition('WAITER', OrderStatus.OUT_FOR_DELIVERY)).not.toThrow();
    expect(() => assertRoleCanTransition('WAITER', OrderStatus.DELIVERED)).not.toThrow();
    expect(() => assertRoleCanTransition('WAITER', OrderStatus.COMPLETED)).not.toThrow();
    expect(() => assertRoleCanTransition('WAITER', OrderStatus.CANCELLED)).not.toThrow();
    expect(() => assertRoleCanTransition('WAITER', OrderStatus.PREPARING)).toThrow(ForbiddenException);
    expect(() => assertRoleCanTransition('WAITER', OrderStatus.READY)).toThrow(ForbiddenException);
  });

  it('admins never perform waiter/chef order work', () => {
    for (const target of Object.values(OrderStatus)) {
      expect(() => assertRoleCanTransition('ADMIN', target)).toThrow(ForbiddenException);
    }
  });

  it('customers may only cancel; system actors may apply event-driven transitions', () => {
    expect(() => assertRoleCanTransition('CUSTOMER', OrderStatus.CANCELLED)).not.toThrow();
    expect(() => assertRoleCanTransition('CUSTOMER', OrderStatus.CONFIRMED)).toThrow(ForbiddenException);
    expect(() => assertRoleCanTransition('SYSTEM', OrderStatus.CONFIRMED)).not.toThrow();
    expect(() => assertRoleCanTransition('SYSTEM', OrderStatus.READY)).not.toThrow();
    expect(() => assertRoleCanTransition('SYSTEM', OrderStatus.CANCELLED)).not.toThrow();
    expect(() => assertRoleCanTransition('SYSTEM', OrderStatus.SERVED)).toThrow(ForbiddenException);
  });
});
