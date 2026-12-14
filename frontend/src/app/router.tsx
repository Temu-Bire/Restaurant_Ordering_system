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

// Lazy-loaded staff/admin pages
const UsersPage = lazy(() => import("../features/users/pages/UsersPage"));
const WaiterDashboardPage = lazy(() => import("../features/reports/pages/WaiterDashboardPage"));
const ChefDashboardPage = lazy(() => import("../features/reports/pages/ChefDashboardPage"));
const ChefTicketsPage = lazy(() => import("../features/reports/pages/ChefTicketsPage"));
const AdminDashboardPage = lazy(() => import("../features/reports/pages/AdminDashboardPage"));
const AdminAlertsPage = lazy(() => import("../features/reports/pages/AdminAlertsPage"));
const ReportsPage = lazy(() => import("../features/reports/pages/ReportsPage"));
const WaiterOrdersPage = lazy(() => import("../features/orders/pages/WaiterOrdersPage"));
const WaiterOrderCreatePage = lazy(() => import("../features/orders/pages/WaiterOrderCreatePage"));
const PaymentsPage = lazy(() => import("../features/payments/pages/PaymentsPage"));
const ChefMenuPage = lazy(() => import("../features/kitchen/pages/ChefMenuPage"));
const StationsPage = lazy(() => import("../features/kitchen/pages/StationsPage"));
const OrdersPage = lazy(() => import("../features/orders/pages/OrdersPage"));
const WaiterTablesPage = lazy(() => import("../features/tables/pages/WaiterTablesPage"));
const TablesPage = lazy(() => import("../features/tables/pages/TablesPage"));
const InventoryPage = lazy(() => import("../features/inventory/pages/InventoryPage"));
const WaiterPaymentsPage = lazy(() => import("../features/payments/pages/WaiterPaymentsPage"));
const WaiterMenuPage = lazy(() => import("../features/menu/pages/WaiterMenuPage"));
const MenuManagementPage = lazy(() => import("../features/menu/pages/MenuManagementPage"));
const SettingsPage = lazy(() => import("../features/settings/pages/SettingsPage"));
const AdminReviewsPage = lazy(() => import("../features/reviews/pages/AdminReviewsPage"));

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
  { label: "Profile", to: PATHS.customer.profile },
];

const waiterNav: NavItem[] = [
  { label: "Dashboard", to: PATHS.waiter.dashboard },
  { label: "Orders", to: PATHS.waiter.orders },
  { label: "New Order", to: PATHS.waiter.newOrder },
  { label: "Tables", to: PATHS.waiter.tables },
  { label: "Reservations", to: PATHS.waiter.reservations },
  { label: "Menu", to: PATHS.waiter.menu },
  { label: "Payments", to: PATHS.waiter.payments },
  { label: "Profile", to: PATHS.waiter.profile },
];

const chefNav: NavItem[] = [
  { label: "Dashboard", to: PATHS.chef.dashboard },
  { label: "Kitchen Tickets", to: PATHS.chef.tickets },
  { label: "Menu", to: PATHS.chef.menu },
  { label: "Inventory", to: PATHS.chef.inventory },
  { label: "Profile", to: PATHS.chef.profile },
];

const adminNav: NavItem[] = [
  { label: "Dashboard", to: PATHS.admin.dashboard },
  { label: "Orders", to: PATHS.admin.orders },
  { label: "Menu", to: PATHS.admin.menu },
  { label: "Tables", to: PATHS.admin.tables },
  { label: "Reservations", to: PATHS.admin.reservations },
  { label: "Inventory", to: PATHS.admin.inventory },
  { label: "Alerts", to: PATHS.admin.alerts },
  { label: "Payments", to: PATHS.admin.payments },
  { label: "Stations", to: PATHS.admin.stations },
  { label: "Users", to: PATHS.admin.users },
  { label: "Reviews", to: PATHS.admin.reviews },
  { label: "Reports", to: PATHS.admin.reports },
  { label: "Settings", to: PATHS.admin.settings },
  { label: "Profile", to: PATHS.admin.profile },
];

/* ---------- Legacy redirects ---------- */

const legacyRedirects = [
  // Cashier consolidated into Waiter
  { from: "/cashier/dashboard", to: PATHS.waiter.dashboard },
  { from: "/cashier/orders", to: PATHS.waiter.orders },
  { from: "/cashier/menu", to: PATHS.waiter.menu },
  { from: "/cashier/tables", to: PATHS.waiter.tables },
  { from: "/cashier/payments", to: PATHS.waiter.payments },
  { from: "/cashier/profile", to: PATHS.waiter.profile },
  { from: "/cashier/*", to: PATHS.waiter.dashboard },
  // Inventory clerk consolidated into Admin
  { from: "/inventory-clerk/dashboard", to: PATHS.admin.dashboard },
  { from: "/inventory-clerk/inventory", to: PATHS.admin.inventory },
  { from: "/inventory-clerk/alerts", to: PATHS.admin.alerts },
  { from: "/inventory-clerk/profile", to: PATHS.admin.profile },
  { from: "/inventory-clerk/*", to: PATHS.admin.dashboard },
  // HQ manager / super admin consolidated into Admin
  { from: "/hq-manager/dashboard", to: PATHS.admin.dashboard },
  { from: "/hq-manager/menu", to: PATHS.admin.menu },
  { from: "/hq-manager/staff", to: PATHS.admin.users },
  { from: "/hq-manager/users", to: PATHS.admin.users },
  { from: "/hq-manager/reports", to: PATHS.admin.reports },
  { from: "/hq-manager/settings", to: PATHS.admin.settings },
  { from: "/hq-manager/profile", to: PATHS.admin.profile },
  { from: "/hq-manager/*", to: PATHS.admin.dashboard },
  { from: "/super-admin/dashboard", to: PATHS.admin.dashboard },
  { from: "/super-admin/menu", to: PATHS.admin.menu },
  { from: "/super-admin/staff", to: PATHS.admin.users },
  { from: "/super-admin/users", to: PATHS.admin.users },
  { from: "/super-admin/settings", to: PATHS.admin.settings },
  { from: "/super-admin/reports", to: PATHS.admin.reports },
  { from: "/super-admin/profile", to: PATHS.admin.profile },
  { from: "/super-admin/*", to: PATHS.admin.dashboard },
  // Branch manager consolidated into Admin
  { from: "/branch-manager/dashboard", to: PATHS.admin.dashboard },
  { from: "/branch-manager/orders", to: PATHS.admin.orders },
  { from: "/branch-manager/menu", to: PATHS.admin.menu },
  { from: "/branch-manager/tables", to: PATHS.admin.tables },
  { from: "/branch-manager/inventory", to: PATHS.admin.inventory },
  { from: "/branch-manager/alerts", to: PATHS.admin.alerts },
  { from: "/branch-manager/staff", to: PATHS.admin.users },
  { from: "/branch-manager/reports", to: PATHS.admin.reports },
  { from: "/branch-manager/settings", to: PATHS.admin.settings },
  { from: "/branch-manager/profile", to: PATHS.admin.profile },
  { from: "/branch-manager/*", to: PATHS.admin.dashboard },
].map(({ from, to }) => ({ path: from, element: <Navigate to={to} replace /> }));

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
      { path: "/chapa-checkout/:orderId/:txRef", element: <LazyRoute><ChapaCheckoutPage /></LazyRoute> },
      ...legacyRedirects,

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

      // Waiter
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
              { path: PATHS.waiter.newOrder, element: <LazyRoute><WaiterOrderCreatePage /></LazyRoute> },
              { path: PATHS.waiter.tables, element: <LazyRoute><WaiterTablesPage /></LazyRoute> },
              { path: PATHS.waiter.reservations, element: <LazyRoute><ReservationsPage /></LazyRoute> },
              { path: PATHS.waiter.menu, element: <LazyRoute><WaiterMenuPage /></LazyRoute> },
              { path: PATHS.waiter.payments, element: <LazyRoute><WaiterPaymentsPage /></LazyRoute> },
              { path: PATHS.waiter.profile, element: <ProfilePage /> },
            ],
          },
        ],
      },

      // Chef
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
              { path: PATHS.chef.menu, element: <LazyRoute><ChefMenuPage /></LazyRoute> },
              { path: PATHS.chef.inventory, element: <LazyRoute><InventoryPage role="staff" /></LazyRoute> },
              { path: PATHS.chef.profile, element: <ProfilePage /> },
            ],
          },
        ],
      },

      // Admin
      {
        element: <RoleRoute role={Role.ADMIN} />,
        children: [
          {
            path: PATHS.admin.root,
            element: <DashboardLayout navItems={adminNav} />,
            children: [
              { index: true, element: <Navigate to={PATHS.admin.dashboard} replace /> },
              { path: PATHS.admin.dashboard, element: <LazyRoute><AdminDashboardPage /></LazyRoute> },
              { path: PATHS.admin.orders, element: <LazyRoute><OrdersPage role="admin" /></LazyRoute> },
              { path: PATHS.admin.menu, element: <LazyRoute><MenuManagementPage title="Menu Management" description="Manage menu items, categories, prices and available quantities" /></LazyRoute> },
              { path: PATHS.admin.tables, element: <LazyRoute><TablesPage role="admin" /></LazyRoute> },
              { path: PATHS.admin.reservations, element: <LazyRoute><ReservationsPage /></LazyRoute> },
              { path: PATHS.admin.inventory, element: <LazyRoute><InventoryPage role="admin" /></LazyRoute> },
              { path: PATHS.admin.alerts, element: <LazyRoute><AdminAlertsPage /></LazyRoute> },
              { path: PATHS.admin.payments, element: <LazyRoute><PaymentsPage role="admin" /></LazyRoute> },
              { path: PATHS.admin.stations, element: <LazyRoute><StationsPage /></LazyRoute> },
              { path: PATHS.admin.users, element: <LazyRoute><UsersPage /></LazyRoute> },
              { path: PATHS.admin.staff, element: <LazyRoute><UsersPage /></LazyRoute> },
              { path: PATHS.admin.reviews, element: <LazyRoute><AdminReviewsPage /></LazyRoute> },
              { path: PATHS.admin.reports, element: <LazyRoute><ReportsPage /></LazyRoute> },
              { path: PATHS.admin.settings, element: <LazyRoute><SettingsPage /></LazyRoute> },
              { path: PATHS.admin.profile, element: <ProfilePage /> },
            ],
          },
        ],
      },
    ],
  },

  // Fallback 404
  { path: "*", element: <NotFoundPage /> },
]);
