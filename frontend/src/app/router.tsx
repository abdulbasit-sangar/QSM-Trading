import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import { NotFoundPage } from "@/components/shared/NotFoundPage";
import { ProtectedRoute } from "@/features/auth/components/ProtectedRoute";

const LoginPage = lazy(() =>
  import("@/features/auth/pages/LoginPage").then((module) => ({ default: module.LoginPage })),
);
const AdminLayout = lazy(() =>
  import("@/layouts/AdminLayout").then((module) => ({ default: module.AdminLayout })),
);
const DashboardPage = lazy(() =>
  import("@/features/trading/pages/TradingDashboardPage").then((module) => ({
    default: module.TradingDashboardPage,
  })),
);
const AuctionPurchasesPage = lazy(() =>
  import("@/features/trading/pages/PurchasesPage").then((module) => ({
    default: () => module.PurchasesPage({ kind: "auction" }),
  })),
);
const LocalPurchasesPage = lazy(() =>
  import("@/features/trading/pages/PurchasesPage").then((module) => ({
    default: () => module.PurchasesPage({ kind: "local" }),
  })),
);
const InventoryPage = lazy(() =>
  import("@/features/trading/pages/InventoryPage").then((module) => ({
    default: module.InventoryPage,
  })),
);
const AuctionSalesPage = lazy(() =>
  import("@/features/trading/pages/SalesPage").then((module) => ({
    default: () => module.SalesPage({ kind: "auction" }),
  })),
);
const LocalSalesPage = lazy(() =>
  import("@/features/trading/pages/SalesPage").then((module) => ({
    default: () => module.SalesPage({ kind: "local" }),
  })),
);
const ProfitLossPage = lazy(() =>
  import("@/features/trading/pages/ProfitLossPage").then((module) => ({
    default: module.ProfitLossPage,
  })),
);
const ReportsPage = lazy(() =>
  import("@/features/trading/pages/ReportsPage").then((module) => ({
    default: module.ReportsPage,
  })),
);
const ChangePasswordPage = lazy(() =>
  import("@/features/account/pages/ChangePasswordPage").then((module) => ({
    default: module.ChangePasswordPage,
  })),
);

function PageFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-pale" role="status">
      <span className="text-sm font-medium text-secondary">Loading QSM Trading…</span>
    </div>
  );
}

export const router = createBrowserRouter([
  { path: "/", element: <Navigate to="/admin/dashboard" replace /> },
  {
    path: "/login",
    element: (
      <Suspense fallback={<PageFallback />}>
        <LoginPage />
      </Suspense>
    ),
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        path: "/admin",
        element: (
          <Suspense fallback={<PageFallback />}>
            <AdminLayout />
          </Suspense>
        ),
        children: [
          { index: true, element: <Navigate to="/admin/dashboard" replace /> },
          {
            path: "dashboard",
            element: (
              <Suspense fallback={<PageFallback />}>
                <DashboardPage />
              </Suspense>
            ),
          },

          {
            path: "auction-purchases",
            element: (<Suspense fallback={<PageFallback />}><AuctionPurchasesPage /></Suspense>),
          },
          {
            path: "local-purchases",
            element: (<Suspense fallback={<PageFallback />}><LocalPurchasesPage /></Suspense>),
          },
          {
            path: "inventory",
            element: (<Suspense fallback={<PageFallback />}><InventoryPage /></Suspense>),
          },
          {
            path: "auction-sales",
            element: (<Suspense fallback={<PageFallback />}><AuctionSalesPage /></Suspense>),
          },
          {
            path: "local-sales",
            element: (<Suspense fallback={<PageFallback />}><LocalSalesPage /></Suspense>),
          },
          {
            path: "profit-loss",
            element: (<Suspense fallback={<PageFallback />}><ProfitLossPage /></Suspense>),
          },
          {
            path: "reports",
            element: (<Suspense fallback={<PageFallback />}><ReportsPage /></Suspense>),
          },
          {
            path: "change-password",
            element: (
              <Suspense fallback={<PageFallback />}>
                <ChangePasswordPage />
              </Suspense>
            ),
          },
        ],
      },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
]);
