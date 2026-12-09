import { generatePath } from "react-router-dom";
import type { Role, User } from "../shared/types/user";
import { Role as RoleEnum, hasRole, ROLE_HIERARCHY } from "../shared/types/user";

export const PATHS = {
  home: "/",
  login: "/login",
  register: "/register",
  notifications: "/notifications",

  customer: {
    root: "/customer",
    home: "/customer/home",
    menu: "/customer/menu",
    cart: "/customer/cart",
    orders: "/customer/orders",
    track: "/customer/orders/:id/track",
    receipt: "/customer/orders/:id/receipt",
    profile: "/customer/profile",
    addresses: "/customer/addresses",
    reservations: "/customer/reservations",
  },

  cashier: {
    root: "/cashier",
    dashboard: "/cashier/dashboard",
    orders: "/cashier/orders",
    menu: "/cashier/menu",
    tables: "/cashier/tables",
    payments: "/cashier/payments",
    profile: "/cashier/profile",
  },

  waiter: {
    root: "/waiter",
    dashboard: "/waiter/dashboard",
    orders: "/waiter/orders",
    tables: "/waiter/tables",
    menu: "/waiter/menu",
    profile: "/waiter/profile",
  },

  chef: {
    root: "/chef",
    dashboard: "/chef/dashboard",
    tickets: "/chef/tickets",
    profile: "/chef/profile",
  },

  inventoryClerk: {
    root: "/inventory-clerk",
    dashboard: "/inventory-clerk/dashboard",
    inventory: "/inventory-clerk/inventory",
    alerts: "/inventory-clerk/alerts",
    profile: "/inventory-clerk/profile",
  },

  branchManager: {
    root: "/branch-manager",
    dashboard: "/branch-manager/dashboard",
    orders: "/branch-manager/orders",
    menu: "/branch-manager/menu",
    tables: "/branch-manager/tables",
    inventory: "/branch-manager/inventory",
    staff: "/branch-manager/staff",
    shifts: "/branch-manager/shifts",
    reports: "/branch-manager/reports",
    settings: "/branch-manager/settings",
    profile: "/branch-manager/profile",
  },

  hqManager: {
    root: "/hq-manager",
    dashboard: "/hq-manager/dashboard",
    branches: "/hq-manager/branches",
    menu: "/hq-manager/menu",
    staff: "/hq-manager/staff",
    reports: "/hq-manager/reports",
    settings: "/hq-manager/settings",
    profile: "/hq-manager/profile",
  },

  superAdmin: {
    root: "/super-admin",
    dashboard: "/super-admin/dashboard",
    branches: "/super-admin/branches",
    users: "/super-admin/users",
    settings: "/super-admin/settings",
    reports: "/super-admin/reports",
    profile: "/super-admin/profile",
  },
} as const;

export const trackPath = (id: string) =>
  generatePath(PATHS.customer.track, { id });
export const receiptPath = (id: string) =>
  generatePath(PATHS.customer.receipt, { id });

export const HOME_BY_ROLE: Record<Role, string> = {
  [RoleEnum.CUSTOMER]: PATHS.customer.home,
  [RoleEnum.CASHIER]: PATHS.cashier.dashboard,
  [RoleEnum.WAITER]: PATHS.waiter.dashboard,
  [RoleEnum.CHEF]: PATHS.chef.dashboard,
  [RoleEnum.INVENTORY_CLERK]: PATHS.inventoryClerk.dashboard,
  [RoleEnum.BRANCH_MANAGER]: PATHS.branchManager.dashboard,
  [RoleEnum.HQ_MANAGER]: PATHS.hqManager.dashboard,
  [RoleEnum.SUPER_ADMIN]: PATHS.superAdmin.dashboard,
};

export function landingPath(user: User, from?: string) {
  const rolePath = HOME_BY_ROLE[user.role];
  if (from) {
    const rolePrefix = `/${user.role.toLowerCase()}`;
    if (from.startsWith(rolePrefix)) return from;
  }
  return rolePath;
}

export { RoleEnum as Role, hasRole, ROLE_HIERARCHY };