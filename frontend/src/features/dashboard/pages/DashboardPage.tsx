import { format } from "date-fns";
import { Boxes, Calculator, ShieldCheck, Truck } from "lucide-react";
import { useEffect } from "react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/features/auth/hooks/useAuth";

const FOUNDATION_CARDS = [
  {
    icon: ShieldCheck,
    title: "Administrator Access",
    description: "Secure sign-in is active for the two QSM Trading administrators.",
    badge: { tone: "success" as const, label: "Active" },
  },
  {
    icon: Boxes,
    title: "Inventory",
    description: "Products, yard and warehouse stock will be managed here.",
    badge: { tone: "neutral" as const, label: "Coming next" },
  },
  {
    icon: Truck,
    title: "Purchasing & Shipping",
    description: "Purchase records, transportation and landed costs will live here.",
    badge: { tone: "neutral" as const, label: "Coming next" },
  },
  {
    icon: Calculator,
    title: "Accounting & Reports",
    description: "Sales, payments, expenses and profit reporting will live here.",
    badge: { tone: "neutral" as const, label: "Coming next" },
  },
];

export function DashboardPage() {
  const { data: admin } = useAuth();

  useEffect(() => {
    document.title = "Dashboard · QSM Trading";
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-forest">
          Welcome{admin ? `, ${admin.adminName}` : ""}
        </h2>
        <p className="mt-1 text-sm text-secondary">
          {format(new Date(), "EEEE, d MMMM yyyy")} · QSM Trading Inventory &amp; Accounting
          System
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {FOUNDATION_CARDS.map((card) => (
          <Card key={card.title} className="transition-shadow hover:shadow-md">
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-control bg-mint text-forest">
                  <card.icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <StatusBadge tone={card.badge.tone}>{card.badge.label}</StatusBadge>
              </div>
              <CardTitle className="pt-2 text-base">{card.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed text-secondary">{card.description}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">System foundation is ready</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="max-w-3xl text-sm leading-relaxed text-secondary">
            The production foundation and administrator authentication are in place.
            Inventory, purchasing, sales, shipping and accounting modules will be added
            step by step on this same design system, without changing how you sign in.
          </p>
          {admin?.lastLoginAt && (
            <p className="mt-3 text-xs text-secondary">
              Last sign-in: {format(new Date(admin.lastLoginAt), "d MMM yyyy, h:mm a")}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
