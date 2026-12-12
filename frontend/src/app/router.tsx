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

// Lazy-loaded role-specific dashboard pages
const WaiterDashboardPage = lazy(() => import("../features/reports/pages/WaiterDashboardPage"));
const ChefDashboardPage = lazy(() => import("../features/reports/pages/ChefDashboardPage"));
const ChefTicketsPage = lazy(() => import("../features/reports/pages/ChefTicketsPage"));
const BranchManagerAlertsPage = lazy(() => import("../features/reports/pages/BranchManagerAlertsPage"));
const BranchManagerDashboardPage = lazy(() => import("../features/reports/pages/BranchManagerDashboardPage"));
const BranchManagerStaffPage = lazy(() => import("../features/reports/pages/BranchManagerStaffPage"));
const BranchManagerShiftsPage = lazy(() => import("../features/reports/pages/BranchManagerShiftsPage"));
const BranchManagerReportsPage = lazy(() => import("../features/reports/pages/BranchManagerReportsPage"));
const SuperAdminDashboardPage = lazy(() => import("../features/reports/pages/SuperAdminDashboardPage"));
const SuperAdminReportsPage = lazy(() => import("../features/reports/pages/SuperAdminReportsPage"));
const SuperAdminSettingsPage = lazy(() => import("../features/reports/pages/SuperAdminSettingsPage"));

// Lazy-loaded shared operational pages
const WaiterOrdersPage = lazy(() => import("../features/orders/pages/WaiterOrdersPage"));
const BranchManagerOrdersPage = lazy(() => import("../features/orders/pages/BranchManagerOrdersPage"));
const WaiterTablesPage = lazy(() => import("../features/tables/pages/WaiterTablesPage"));
const BranchManagerTablesPage = lazy(() => import("../features/tables/pages/BranchManagerTablesPage"));
const BranchManagerInventoryPage = lazy(() => import("../features/inventory/pages/BranchManagerInventoryPage"));
const WaiterPaymentsPage = lazy(() => import("../features/payments/pages/WaiterPaymentsPage"));
const WaiterMenuPage = lazy(() => import("../features/menu/pages/WaiterMenuPage"));
const BranchManagerMenuPage = lazy(() => import("../features/menu/pages/BranchManagerMenuPage"));
const SuperAdminMenuPage = lazy(() => import("../features/menu/pages/SuperAdminMenuPage"));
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

const waiterNav: NavItem[] = [
  { label: "Dashboard", to: PATHS.waiter.dashboard },
  { label: "Orders", to: PATHS.waiter.orders },
  { label: "Tables", to: PATHS.waiter.tables },
  { label: "Menu", to: PATHS.waiter.menu },
  { label: "Payments", to: PATHS.waiter.payments },
  { label: "Notifications", to: PATHS.notifications },
  { label: "Profile", to: PATHS.waiter.profile },
];

const chefNav: NavItem[] = [
  { label: "Dashboard", to: PATHS.chef.dashboard },
  { label: "Kitchen Tickets", to: PATHS.chef.tickets },
  { label: "Notifications", to: PATHS.notifications },
  { label: "Profile", to: PATHS.chef.profile },
];

const branchManagerNav: NavItem[] = [
  { label: "Dashboard", to: PATHS.branchManager.dashboard },
  { label: "Orders", to: PATHS.branchManager.orders },
  { label: "Menu", to: PATHS.branchManager.menu },
  { label: "Tables", to: PATHS.branchManager.tables },
  { label: "Inventory", to: PATHS.branchManager.inventory },
  { label: "Alerts", to: PATHS.branchManager.alerts },
  { label: "Staff", to: PATHS.branchManager.staff },
  { label: "Shifts", to: PATHS.branchManager.shifts },
  { label: "Reports", to: PATHS.branchManager.reports },
  { label: "Notifications", to: PATHS.notifications },
  { label: "Settings", to: PATHS.branchManager.settings },
  { label: "Profile", to: PATHS.branchManager.profile },
];

const superAdminNav: NavItem[] = [
  { label: "Dashboard", to: PATHS.superAdmin.dashboard },
  { label: "Branches", to: PATHS.superAdmin.branches },
  { label: "Menu", to: PATHS.superAdmin.menu },
  { label: "Users", to: PATHS.superAdmin.users },
  { label: "Staff", to: PATHS.superAdmin.staff },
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

      // Legacy role URL redirects (consolidated roles)
      { path: "/cashier/dashboard", element: <Navigate to={PATHS.waiter.dashboard} replace /> },
      { path: "/cashier/orders", element: <Navigate to={PATHS.waiter.orders} replace /> },
      { path: "/cashier/menu", element: <Navigate to={PATHS.waiter.menu} replace /> },
      { path: "/cashier/tables", element: <Navigate to={PATHS.waiter.tables} replace /> },
      { path: "/cashier/payments", element: <Navigate to={PATHS.waiter.payments} replace /> },
      { path: "/cashier/profile", element: <Navigate to={PATHS.waiter.profile} replace /> },
      { path: "/cashier/*", element: <Navigate to={PATHS.waiter.dashboard} replace /> },
      { path: "/inventory-clerk/dashboard", element: <Navigate to={PATHS.branchManager.dashboard} replace /> },
      { path: "/inventory-clerk/inventory", element: <Navigate to={PATHS.branchManager.inventory} replace /> },
      { path: "/inventory-clerk/alerts", element: <Navigate to={PATHS.branchManager.alerts} replace /> },
      { path: "/inventory-clerk/profile", element: <Navigate to={PATHS.branchManager.profile} replace /> },
      { path: "/inventory-clerk/*", element: <Navigate to={PATHS.branchManager.dashboard} replace /> },
      { path: "/hq-manager/dashboard", element: <Navigate to={PATHS.superAdmin.dashboard} replace /> },
      { path: "/hq-manager/branches", element: <Navigate to={PATHS.superAdmin.branches} replace /> },
      { path: "/hq-manager/menu", element: <Navigate to={PATHS.superAdmin.menu} replace /> },
      { path: "/hq-manager/staff", element: <Navigate to={PATHS.superAdmin.staff} replace /> },
      { path: "/hq-manager/reports", element: <Navigate to={PATHS.superAdmin.reports} replace /> },
      { path: "/hq-manager/settings", element: <Navigate to={PATHS.superAdmin.settings} replace /> },
      { path: "/hq-manager/profile", element: <Navigate to={PATHS.superAdmin.profile} replace /> },
      { path: "/hq-manager/*", element: <Navigate to={PATHS.superAdmin.dashboard} replace /> },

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
              { path: PATHS.waiter.payments, element: <LazyRoute><WaiterPaymentsPage /></LazyRoute> },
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
              { path: PATHS.branchManager.alerts, element: <LazyRoute><BranchManagerAlertsPage /></LazyRoute> },
              { path: PATHS.branchManager.staff, element: <LazyRoute><BranchManagerStaffPage /></LazyRoute> },
              { path: PATHS.branchManager.shifts, element: <LazyRoute><BranchManagerShiftsPage /></LazyRoute> },
              { path: PATHS.branchManager.reports, element: <LazyRoute><BranchManagerReportsPage /></LazyRoute> },
              { path: PATHS.branchManager.settings, element: <LazyRoute><BranchSettingsPage /></LazyRoute> },
              { path: PATHS.branchManager.profile, element: <ProfilePage /> },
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
              { path: PATHS.superAdmin.menu, element: <LazyRoute><SuperAdminMenuPage /></LazyRoute> },
              { path: PATHS.superAdmin.users, element: <LazyRoute><UsersPage /></LazyRoute> },
              { path: PATHS.superAdmin.staff, element: <LazyRoute><UsersPage /></LazyRoute> },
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