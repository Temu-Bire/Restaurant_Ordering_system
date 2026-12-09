import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";

import DashboardLayout from "../shared/components/layout/DashboardLayout";
import AuthLayout from "../shared/components/layout/AuthLayout";
import type { NavItem } from "../shared/components/layout/Sidebar";

import LandingPage from "../pages/LandingPage";
import NotFoundPage from "../pages/NotFoundPage";

import LoginPage from "../features/auth/pages/LoginPage";
import RegisterPage from "../features/auth/pages/RegisterPage";

import HomePage from "../features/menu/pages/HomePage";
import MenuPage from "../features/menu/pages/MenuPage";
import CartPage from "../features/cart/pages/CartPage";
import ProfilePage from "../features/users/pages/ProfilePage";

// Lazy-loaded customer secondary flows
const MyOrdersPage = lazy(() => import("../features/orders/pages/MyOrdersPage"));
const OrderTrackingPage = lazy(() => import("../features/orders/pages/OrderTrackingPage"));
const ReceiptPage = lazy(() => import("../features/payments/pages/ReceiptPage"));
const ChapaCheckoutPage = lazy(() => import("../features/payments/pages/ChapaCheckoutPage"));
const AddressesPage = lazy(() => import("../features/addresses/pages/AddressesPage"));
const ReservationsPage = lazy(() => import("../features/orders/pages/ReservationsPage"));

// Lazy-loaded existing staff/admin pages (reused for multiple roles)
const UsersPage = lazy(() => import("../features/users/pages/UsersPage"));
const SettingsPage = lazy(() => import("../features/settings/pages/SettingsPage"));

// Lazy-loaded role-specific dashboard pages
const CashierDashboardPage = lazy(() => import("../features/reports/pages/CashierDashboardPage"));
const WaiterDashboardPage = lazy(() => import("../features/reports/pages/WaiterDashboardPage"));
const ChefDashboardPage = lazy(() => import("../features/reports/pages/ChefDashboardPage"));
const ChefTicketsPage = lazy(() => import("../features/reports/pages/ChefTicketsPage"));
const InventoryClerkDashboardPage = lazy(() => import("../features/reports/pages/InventoryClerkDashboardPage"));
const InventoryClerkAlertsPage = lazy(() => import("../features/reports/pages/InventoryClerkAlertsPage"));
const BranchManagerDashboardPage = lazy(() => import("../features/reports/pages/BranchManagerDashboardPage"));
const BranchManagerStaffPage = lazy(() => import("../features/reports/pages/BranchManagerStaffPage"));
const BranchManagerShiftsPage = lazy(() => import("../features/reports/pages/BranchManagerShiftsPage"));
const BranchManagerReportsPage = lazy(() => import("../features/reports/pages/BranchManagerReportsPage"));
const HQManagerDashboardPage = lazy(() => import("../features/reports/pages/HQManagerDashboardPage"));
const HQManagerStaffPage = lazy(() => import("../features/reports/pages/HQManagerStaffPage"));
const HQManagerReportsPage = lazy(() => import("../features/reports/pages/ReportsPage"));
const SuperAdminDashboardPage = lazy(() => import("../features/reports/pages/SuperAdminDashboardPage"));
const SuperAdminReportsPage = lazy(() => import("../features/reports/pages/SuperAdminReportsPage"));
const SuperAdminSettingsPage = lazy(() => import("../features/reports/pages/SuperAdminSettingsPage"));

// Lazy-loaded shared operational pages
const CashierOrdersPage = lazy(() => import("../features/orders/pages/CashierOrdersPage"));
const WaiterOrdersPage = lazy(() => import("../features/orders/pages/WaiterOrdersPage"));
const BranchManagerOrdersPage = lazy(() => import("../features/orders/pages/BranchManagerOrdersPage"));
const CashierTablesPage = lazy(() => import("../features/tables/pages/CashierTablesPage"));
const WaiterTablesPage = lazy(() => import("../features/tables/pages/WaiterTablesPage"));
const BranchManagerTablesPage = lazy(() => import("../features/tables/pages/BranchManagerTablesPage"));
const InventoryClerkInventoryPage = lazy(() => import("../features/inventory/pages/InventoryClerkInventoryPage"));
const BranchManagerInventoryPage = lazy(() => import("../features/inventory/pages/BranchManagerInventoryPage"));
const CashierPaymentsPage = lazy(() => import("../features/payments/pages/CashierPaymentsPage"));
const CashierMenuPage = lazy(() => import("../features/menu/pages/CashierMenuPage"));
const WaiterMenuPage = lazy(() => import("../features/menu/pages/WaiterMenuPage"));
const BranchManagerMenuPage = lazy(() => import("../features/menu/pages/BranchManagerMenuPage"));
const HQManagerMenuPage = lazy(() => import("../features/menu/pages/HQManagerMenuPage"));
const BranchesPage = lazy(() => import("../features/branches/pages/BranchesPage"));
const BranchSettingsPage = lazy(() => import("../features/settings/pages/BranchSettingsPage"));

// Lazy-loaded shared pages accessible to all roles
const NotificationsPage = lazy(() => import("../features/notifications/pages/NotificationsPage"));

import GuestRoute from "./guards/GuestRoute";
import ProtectedRoute from "./guards/ProtectedRoute";
import RoleRoute from "./guards/RoleRoute";
import { PATHS, Role } from "./paths";

function LazyRoute({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center p-8">
          <div className="size-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

/* ---------- Sidebar menus ---------- */

const customerNav: NavItem[] = [
  { label: "Home", to: PATHS.customer.home },
  { label: "Menu", to: PATHS.customer.menu },
  { label: "My Orders", to: PATHS.customer.orders },
  { label: "Cart", to: PATHS.customer.cart },
  { label: "Addresses", to: PATHS.customer.addresses },
  { label: "Reservations", to: PATHS.customer.reservations },
  { label: "Notifications", to: PATHS.notifications },
  { label: "Profile", to: PATHS.customer.profile },
];

const cashierNav: NavItem[] = [
  { label: "Dashboard", to: PATHS.cashier.dashboard },
  { label: "Orders", to: PATHS.cashier.orders },
  { label: "Menu", to: PATHS.cashier.menu },
  { label: "Tables", to: PATHS.cashier.tables },
  { label: "Payments", to: PATHS.cashier.payments },
  { label: "Notifications", to: PATHS.notifications },
  { label: "Profile", to: PATHS.cashier.profile },
];

const waiterNav: NavItem[] = [
  { label: "Dashboard", to: PATHS.waiter.dashboard },
  { label: "Orders", to: PATHS.waiter.orders },
  { label: "Tables", to: PATHS.waiter.tables },
  { label: "Menu", to: PATHS.waiter.menu },
  { label: "Notifications", to: PATHS.notifications },
  { label: "Profile", to: PATHS.waiter.profile },
];

const chefNav: NavItem[] = [
  { label: "Dashboard", to: PATHS.chef.dashboard },
  { label: "Kitchen Tickets", to: PATHS.chef.tickets },
  { label: "Notifications", to: PATHS.notifications },
  { label: "Profile", to: PATHS.chef.profile },
];

const inventoryClerkNav: NavItem[] = [
  { label: "Dashboard", to: PATHS.inventoryClerk.dashboard },
  { label: "Inventory", to: PATHS.inventoryClerk.inventory },
  { label: "Alerts", to: PATHS.inventoryClerk.alerts },
  { label: "Notifications", to: PATHS.notifications },
  { label: "Profile", to: PATHS.inventoryClerk.profile },
];

const branchManagerNav: NavItem[] = [
  { label: "Dashboard", to: PATHS.branchManager.dashboard },
  { label: "Orders", to: PATHS.branchManager.orders },
  { label: "Menu", to: PATHS.branchManager.menu },
  { label: "Tables", to: PATHS.branchManager.tables },
  { label: "Inventory", to: PATHS.branchManager.inventory },
  { label: "Staff", to: PATHS.branchManager.staff },
  { label: "Shifts", to: PATHS.branchManager.shifts },
  { label: "Reports", to: PATHS.branchManager.reports },
  { label: "Notifications", to: PATHS.notifications },
  { label: "Settings", to: PATHS.branchManager.settings },
  { label: "Profile", to: PATHS.branchManager.profile },
];

const hqManagerNav: NavItem[] = [
  { label: "Dashboard", to: PATHS.hqManager.dashboard },
  { label: "Branches", to: PATHS.hqManager.branches },
  { label: "Menu", to: PATHS.hqManager.menu },
  { label: "Staff", to: PATHS.hqManager.staff },
  { label: "Reports", to: PATHS.hqManager.reports },
  { label: "Notifications", to: PATHS.notifications },
  { label: "Settings", to: PATHS.hqManager.settings },
  { label: "Profile", to: PATHS.hqManager.profile },
];

const superAdminNav: NavItem[] = [
  { label: "Dashboard", to: PATHS.superAdmin.dashboard },
  { label: "Branches", to: PATHS.superAdmin.branches },
  { label: "Users", to: PATHS.superAdmin.users },
  { label: "Settings", to: PATHS.superAdmin.settings },
  { label: "Reports", to: PATHS.superAdmin.reports },
  { label: "Notifications", to: PATHS.notifications },
  { label: "Profile", to: PATHS.superAdmin.profile },
];

/* ---------- Route table ---------- */
export const router = createBrowserRouter([
  // Public
  { path: PATHS.home, element: <LandingPage /> },

  // Full-page authentication flow (for guests)
  {
    element: <GuestRoute />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: PATHS.login, element: <LoginPage /> },
          { path: PATHS.register, element: <RegisterPage /> },
        ],
      },
    ],
  },

  // Everything below requires login, then the right role
  {
    element: <ProtectedRoute />,
    children: [
      { path: "/chapa-checkout/:txRef", element: <LazyRoute><ChapaCheckoutPage /></LazyRoute> },
      { path: PATHS.notifications, element: <LazyRoute><NotificationsPage /></LazyRoute> },

      // Customer
      {
        element: <RoleRoute role={Role.CUSTOMER} />,
        children: [
          {
            path: PATHS.customer.root,
            element: <DashboardLayout navItems={customerNav} />,
            children: [
              { index: true, element: <Navigate to={PATHS.customer.home} replace /> },
              { path: PATHS.customer.home, element: <HomePage /> },
              { path: PATHS.customer.menu, element: <MenuPage /> },
              { path: PATHS.customer.cart, element: <CartPage /> },
              { path: PATHS.customer.orders, element: <LazyRoute><MyOrdersPage /></LazyRoute> },
              { path: PATHS.customer.track, element: <LazyRoute><OrderTrackingPage /></LazyRoute> },
              { path: PATHS.customer.receipt, element: <LazyRoute><ReceiptPage /></LazyRoute> },
              { path: PATHS.customer.profile, element: <ProfilePage /> },
              { path: PATHS.customer.addresses, element: <LazyRoute><AddressesPage /></LazyRoute> },
              { path: PATHS.customer.reservations, element: <LazyRoute><ReservationsPage /></LazyRoute> },
            ],
          },
        ],
      },

      // Cashier - uses role-specific pages
      {
        element: <RoleRoute role={Role.CASHIER} />,
        children: [
          {
            path: PATHS.cashier.root,
            element: <DashboardLayout navItems={cashierNav} />,
            children: [
              { index: true, element: <Navigate to={PATHS.cashier.dashboard} replace /> },
              { path: PATHS.cashier.dashboard, element: <LazyRoute><CashierDashboardPage /></LazyRoute> },
              { path: PATHS.cashier.orders, element: <LazyRoute><CashierOrdersPage /></LazyRoute> },
              { path: PATHS.cashier.menu, element: <LazyRoute><CashierMenuPage /></LazyRoute> },
              { path: PATHS.cashier.tables, element: <LazyRoute><CashierTablesPage /></LazyRoute> },
              { path: PATHS.cashier.payments, element: <LazyRoute><CashierPaymentsPage /></LazyRoute> },
              { path: PATHS.cashier.profile, element: <ProfilePage /> },
            ],
          },
        ],
      },

      // Waiter - uses role-specific pages
      {
        element: <RoleRoute role={Role.WAITER} />,
        children: [
          {
            path: PATHS.waiter.root,
            element: <DashboardLayout navItems={waiterNav} />,
            children: [
              { index: true, element: <Navigate to={PATHS.waiter.dashboard} replace /> },
              { path: PATHS.waiter.dashboard, element: <LazyRoute><WaiterDashboardPage /></LazyRoute> },
              { path: PATHS.waiter.orders, element: <LazyRoute><WaiterOrdersPage /></LazyRoute> },
              { path: PATHS.waiter.tables, element: <LazyRoute><WaiterTablesPage /></LazyRoute> },
              { path: PATHS.waiter.menu, element: <LazyRoute><WaiterMenuPage /></LazyRoute> },
              { path: PATHS.waiter.profile, element: <ProfilePage /> },
            ],
          },
        ],
      },

      // Chef - uses role-specific pages
      {
        element: <RoleRoute role={Role.CHEF} />,
        children: [
          {
            path: PATHS.chef.root,
            element: <DashboardLayout navItems={chefNav} />,
            children: [
              { index: true, element: <Navigate to={PATHS.chef.dashboard} replace /> },
              { path: PATHS.chef.dashboard, element: <LazyRoute><ChefDashboardPage /></LazyRoute> },
              { path: PATHS.chef.tickets, element: <LazyRoute><ChefTicketsPage /></LazyRoute> },
              { path: PATHS.chef.profile, element: <ProfilePage /> },
            ],
          },
        ],
      },

      // Inventory Clerk - uses role-specific pages
      {
        element: <RoleRoute role={Role.INVENTORY_CLERK} />,
        children: [
          {
            path: PATHS.inventoryClerk.root,
            element: <DashboardLayout navItems={inventoryClerkNav} />,
            children: [
              { index: true, element: <Navigate to={PATHS.inventoryClerk.dashboard} replace /> },
              { path: PATHS.inventoryClerk.dashboard, element: <LazyRoute><InventoryClerkDashboardPage /></LazyRoute> },
              { path: PATHS.inventoryClerk.inventory, element: <LazyRoute><InventoryClerkInventoryPage /></LazyRoute> },
              { path: PATHS.inventoryClerk.alerts, element: <LazyRoute><InventoryClerkAlertsPage /></LazyRoute> },
              { path: PATHS.inventoryClerk.profile, element: <ProfilePage /> },
            ],
          },
        ],
      },

      // Branch Manager - uses role-specific pages
      {
        element: <RoleRoute role={Role.BRANCH_MANAGER} />,
        children: [
          {
            path: PATHS.branchManager.root,
            element: <DashboardLayout navItems={branchManagerNav} />,
            children: [
              { index: true, element: <Navigate to={PATHS.branchManager.dashboard} replace /> },
              { path: PATHS.branchManager.dashboard, element: <LazyRoute><BranchManagerDashboardPage /></LazyRoute> },
              { path: PATHS.branchManager.orders, element: <LazyRoute><BranchManagerOrdersPage /></LazyRoute> },
              { path: PATHS.branchManager.menu, element: <LazyRoute><BranchManagerMenuPage /></LazyRoute> },
              { path: PATHS.branchManager.tables, element: <LazyRoute><BranchManagerTablesPage /></LazyRoute> },
              { path: PATHS.branchManager.inventory, element: <LazyRoute><BranchManagerInventoryPage /></LazyRoute> },
              { path: PATHS.branchManager.staff, element: <LazyRoute><BranchManagerStaffPage /></LazyRoute> },
              { path: PATHS.branchManager.shifts, element: <LazyRoute><BranchManagerShiftsPage /></LazyRoute> },
              { path: PATHS.branchManager.reports, element: <LazyRoute><BranchManagerReportsPage /></LazyRoute> },
              { path: PATHS.branchManager.settings, element: <LazyRoute><BranchSettingsPage /></LazyRoute> },
              { path: PATHS.branchManager.profile, element: <ProfilePage /> },
            ],
          },
        ],
      },

      // HQ Manager - uses role-specific pages
      {
        element: <RoleRoute role={Role.HQ_MANAGER} />,
        children: [
          {
            path: PATHS.hqManager.root,
            element: <DashboardLayout navItems={hqManagerNav} />,
            children: [
              { index: true, element: <Navigate to={PATHS.hqManager.dashboard} replace /> },
              { path: PATHS.hqManager.dashboard, element: <LazyRoute><HQManagerDashboardPage /></LazyRoute> },
              { path: PATHS.hqManager.branches, element: <LazyRoute><BranchesPage /></LazyRoute> },
              { path: PATHS.hqManager.menu, element: <LazyRoute><HQManagerMenuPage /></LazyRoute> },
              { path: PATHS.hqManager.staff, element: <LazyRoute><HQManagerStaffPage /></LazyRoute> },
              { path: PATHS.hqManager.reports, element: <LazyRoute><HQManagerReportsPage /></LazyRoute> },
              { path: PATHS.hqManager.settings, element: <LazyRoute><SettingsPage /></LazyRoute> },
              { path: PATHS.hqManager.profile, element: <ProfilePage /> },
            ],
          },
        ],
      },

      // Super Admin - uses role-specific pages
      {
        element: <RoleRoute role={Role.SUPER_ADMIN} />,
        children: [
          {
            path: PATHS.superAdmin.root,
            element: <DashboardLayout navItems={superAdminNav} />,
            children: [
              { index: true, element: <Navigate to={PATHS.superAdmin.dashboard} replace /> },
              { path: PATHS.superAdmin.dashboard, element: <LazyRoute><SuperAdminDashboardPage /></LazyRoute> },
              { path: PATHS.superAdmin.branches, element: <LazyRoute><BranchesPage /></LazyRoute> },
              { path: PATHS.superAdmin.users, element: <LazyRoute><UsersPage /></LazyRoute> },
              { path: PATHS.superAdmin.settings, element: <LazyRoute><SuperAdminSettingsPage /></LazyRoute> },
              { path: PATHS.superAdmin.reports, element: <LazyRoute><SuperAdminReportsPage /></LazyRoute> },
              { path: PATHS.superAdmin.profile, element: <ProfilePage /> },
            ],
          },
        ],
      },
    ],
  },

  // Fallback 404
  { path: "*", element: <NotFoundPage /> },
]);