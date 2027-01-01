import { useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Boxes,
  Calculator,
  ChevronLeft,
  Gavel,
  HandCoins,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  ShoppingCart,
  Store,
  X,
} from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Logo } from "@/components/shared/Logo";
import { Button } from "@/components/ui/button";
import { AUTH_QUERY_KEY, useAuth } from "@/features/auth/hooks/useAuth";
import { authService } from "@/features/auth/services/authService";
import { cn } from "@/lib/utils";

const NAV_SECTIONS = [
  {
    heading: "Menu",
    items: [{ to: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    heading: "Vehicle Purchases",
    items: [
      { to: "/admin/auction-purchases", label: "Auction Purchases", icon: Gavel },
      { to: "/admin/local-purchases", label: "Local Purchases", icon: ShoppingCart },
    ],
  },
  {
    heading: "Inventory",
    items: [{ to: "/admin/inventory", label: "Vehicle Inventory", icon: Boxes }],
  },
  {
    heading: "Vehicle Sales",
    items: [
      { to: "/admin/auction-sales", label: "Auction Sales", icon: HandCoins },
      { to: "/admin/local-sales", label: "Local Sales", icon: Store },
    ],
  },
  {
    heading: "Finance",
    items: [
      { to: "/admin/profit-loss", label: "Profit & Loss", icon: Calculator },
      { to: "/admin/reports", label: "Auction Reports", icon: BarChart3 },
      { to: "/admin/change-password", label: "Change Password", icon: KeyRound },
    ],
  },
];

const PAGE_TITLES: Record<string, string> = {
  "/admin/dashboard": "Dashboard",
  "/admin/auction-purchases": "Auction Purchases",
  "/admin/local-purchases": "Local Purchases",
  "/admin/inventory": "Vehicle Inventory",
  "/admin/auction-sales": "Auction Sales",
  "/admin/local-sales": "Local Sales",
  "/admin/profit-loss": "Profit & Loss",
  "/admin/reports": "Auction Reports",
  "/admin/change-password": "Change Password",
};

export function AdminLayout() {
  const { data: admin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await authService.logout();
    } catch {
      // The session cookie may already be expired; local state is cleared either way.
    } finally {
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      queryClient.removeQueries({ queryKey: AUTH_QUERY_KEY });
      setLoggingOut(false);
      navigate("/login", { replace: true });
      toast.success("You have been signed out.");
    }
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          "flex items-center border-b border-white/10 px-5 py-5",
          collapsed && "justify-center px-2",
        )}
      >
        <Logo variant="light" compact={collapsed} />
      </div>

      <nav aria-label="Admin" className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
        {NAV_SECTIONS.map((section) => (
          <div key={section.heading} className="space-y-1">
            {!collapsed && (
              <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-mint/50">
                {section.heading}
              </p>
            )}
            {section.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-medium text-mint/85 transition-colors hover:bg-white/10 hover:text-white",
                    isActive && "bg-primary/25 text-white shadow-sm",
                    collapsed && "justify-center px-2",
                  )
                }
              >
                <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                {!collapsed && <span>{item.label}</span>}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 px-3 py-4">
        {admin && !collapsed && (
          <div className="mb-3 px-2">
            <p className="truncate text-sm font-semibold text-white">{admin.adminName}</p>
            <p className="text-xs text-mint/70">Super Admin</p>
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          title={collapsed ? "Sign out" : undefined}
          className={cn(
            "flex w-full items-center gap-3 rounded-control px-3 py-2.5 text-sm font-medium text-mint/85 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50",
            collapsed && "justify-center px-2",
          )}
        >
          <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
          {!collapsed && <span>{loggingOut ? "Signing out…" : "Sign out"}</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-pale">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden bg-forest transition-[width] duration-200 lg:block",
          collapsed ? "w-[76px]" : "w-64",
        )}
      >
        {sidebar}
        <button
          type="button"
          onClick={() => setCollapsed((value) => !value)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="absolute -right-3 top-20 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-surface text-forest shadow-card transition-transform hover:bg-mint"
        >
          <ChevronLeft
            className={cn("h-4 w-4 transition-transform", collapsed && "rotate-180")}
            aria-hidden="true"
          />
        </button>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 bg-forest-deep/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-64 bg-forest shadow-xl">
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 flex h-8 w-8 items-center justify-center rounded-md text-mint hover:bg-white/10"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className={cn("transition-[padding] duration-200", collapsed ? "lg:pl-[76px]" : "lg:pl-64")}>
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur sm:px-6 lg:px-8">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Open menu"
            onClick={() => setMobileOpen(true)}
          >
            <Menu aria-hidden="true" />
          </Button>
          <div className="min-w-0">
            <p className="text-xs text-secondary">QSM Trading / Admin</p>
            <h1 className="truncate text-base font-semibold text-forest">
              {PAGE_TITLES[location.pathname] ?? "Admin"}
            </h1>
          </div>
          {admin && (
            <div className="ml-auto flex items-center gap-3">
              <div className="hidden text-right sm:block">
                <p className="text-sm font-medium text-ink">{admin.adminName}</p>
                <p className="text-xs text-secondary">Super Admin</p>
              </div>
              <div
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-mint text-sm font-bold text-forest"
              >
                {admin.adminName.charAt(0).toUpperCase()}
              </div>
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
