import { Role, type JwtPayload } from '@app/contracts/roles.js';
import { evaluateBranchAccess } from './branch-access.js';

function payload(overrides: Partial<JwtPayload> = {}): JwtPayload {
  return {
    sub: 'user-1',
    email: 'user@example.com',
    globalRole: Role.CASHIER,
    branchMemberships: [{ branchId: 'branch-a', role: Role.CASHIER, isDefault: true }],
    ...overrides,
  };
}

describe('evaluateBranchAccess', () => {
  it('allows any branch when no branch is requested', () => {
    expect(evaluateBranchAccess(payload(), undefined).allowed).toBe(true);
  });

  it('allows SUPER_ADMIN and HQ_MANAGER at any branch', () => {
    expect(evaluateBranchAccess(payload({ globalRole: Role.SUPER_ADMIN }), 'branch-b').allowed).toBe(true);
    expect(evaluateBranchAccess(payload({ globalRole: Role.HQ_MANAGER }), 'branch-b').allowed).toBe(true);
  });

  it('allows a member at their own branch', () => {
    expect(evaluateBranchAccess(payload(), 'branch-a').allowed).toBe(true);
  });

  it('denies a cashier at another branch where they have no membership', () => {
    const decision = evaluateBranchAccess(payload(), 'branch-b');
    expect(decision.allowed).toBe(false);
  });

  it('allows a customer with no staff membership at any branch context', () => {
    const customer = payload({
      globalRole: Role.CUSTOMER,
      branchMemberships: [],
    });
    expect(evaluateBranchAccess(customer, 'branch-b').allowed).toBe(true);
  });

  it('denies a customer holding a staff membership at a non-member branch', () => {
    const mixed = payload({
      globalRole: Role.CUSTOMER,
      branchMemberships: [{ branchId: 'branch-a', role: Role.WAITER, isDefault: true }],
    });
    expect(evaluateBranchAccess(mixed, 'branch-a').allowed).toBe(true);
    expect(evaluateBranchAccess(mixed, 'branch-b').allowed).toBe(false);
  });

  it('falls back to service-level checks when a staff user has no memberships in the token', () => {
    const staffNoMembership = payload({ branchMemberships: [] });
    expect(evaluateBranchAccess(staffNoMembership, 'branch-b').allowed).toBe(true);
  });
});
