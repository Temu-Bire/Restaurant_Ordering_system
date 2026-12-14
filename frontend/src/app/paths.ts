import { generatePath } from "react-router-dom";
import type { Role, User } from "../shared/types/user";
import { Role as RoleEnum, hasRole, ROLE_HIERARCHY } from "../shared/types/user";

export const PATHS = {
  home: "/",
  login: "/login",
  register: "/register",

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

  waiter: {
    root: "/waiter",
    dashboard: "/waiter/dashboard",
    orders: "/waiter/orders",
    newOrder: "/waiter/orders/new",
    tables: "/waiter/tables",
    reservations: "/waiter/reservations",
    menu: "/waiter/menu",
    payments: "/waiter/payments",
    profile: "/waiter/profile",
  },

  chef: {
    root: "/chef",
    dashboard: "/chef/dashboard",
    tickets: "/chef/tickets",
    menu: "/chef/menu",
    inventory: "/chef/inventory",
    profile: "/chef/profile",
  },

  admin: {
    root: "/admin",
    dashboard: "/admin/dashboard",
    orders: "/admin/orders",
    menu: "/admin/menu",
    tables: "/admin/tables",
    reservations: "/admin/reservations",
    inventory: "/admin/inventory",
    alerts: "/admin/alerts",
    users: "/admin/users",
    staff: "/admin/staff",
    payments: "/admin/payments",
    stations: "/admin/stations",
    reviews: "/admin/reviews",
    reports: "/admin/reports",
    settings: "/admin/settings",
    profile: "/admin/profile",
  },
} as const;

export const trackPath = (id: string) =>
  generatePath(PATHS.customer.track, { id });
export const receiptPath = (id: string) =>
  generatePath(PATHS.customer.receipt, { id });

export const HOME_BY_ROLE: Record<Role, string> = {
  [RoleEnum.CUSTOMER]: PATHS.customer.home,
  [RoleEnum.WAITER]: PATHS.waiter.dashboard,
  [RoleEnum.CHEF]: PATHS.chef.dashboard,
  [RoleEnum.ADMIN]: PATHS.admin.dashboard,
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
