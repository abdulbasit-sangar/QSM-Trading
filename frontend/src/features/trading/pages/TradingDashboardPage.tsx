import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Boxes, Car, HandCoins, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { formatJpy } from "../calculations";
import { EmptyState, LoadingState, ProfitBadge, VehicleStatusBadge } from "../components/shared";
import { tradingService } from "../services/tradingService";
import type { Purchase, Sale, Vehicle } from "../types";
import { MonthlyBars } from "./ReportsPage";

export function TradingDashboardPage() {
  const { data: admin } = useAuth();
  const summary = useQuery({ queryKey: ["trading-summary"], queryFn: () => tradingService.summary() });
  const cards = summary.data?.cards ?? {};
  const statCards = [
    { icon: Car, label: "Total Vehicles Purchased", value: String(cards.totalPurchased ?? 0), sub: `${cards.auctionPurchases ?? 0} auction · ${cards.localPurchases ?? 0} local` },
    { icon: HandCoins, label: "Total Vehicles Sold", value: String(cards.totalSold ?? 0), sub: `${cards.auctionSales ?? 0} auction · ${cards.localSales ?? 0} local` },
    { icon: Boxes, label: "Vehicles in Stock", value: String(cards.vehiclesInStock ?? 0), sub: `Stock value ${formatJpy(cards.stockAcquisitionValue ?? 0)}` },
    { icon: Wallet, label: "Sales Revenue", value: formatJpy(cards.totalSalesRevenue ?? 0), sub: `Net proceeds ${formatJpy(cards.netProceeds ?? 0)}` },
    { icon: TrendingUp, label: "Realized Profit", value: formatJpy(cards.realizedProfit ?? 0), sub: `Net ${formatJpy(cards.realizedProfitLoss ?? 0)}` },
    { icon: TrendingDown, label: "Realized Loss", value: formatJpy(cards.realizedLoss ?? 0), sub: "Loss-making sales only" },
    { icon: Wallet, label: "Outstanding Receivables", value: formatJpy(cards.outstandingReceivables ?? 0), sub: `Cash received ${formatJpy(cards.cashReceived ?? 0)}` },
    { icon: Wallet, label: "Outstanding Payables", value: formatJpy(cards.outstandingPayables ?? 0), sub: `Paid ${formatJpy(cards.purchaseAmountPaid ?? 0)}` },
  ];
  const vehicleOf = (item: Purchase | Sale) => item.vehicle as Vehicle;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-forest">
          Welcome{admin ? `, ${admin.adminName}` : ""}
        </h2>
        <p className="mt-1 text-sm text-secondary">
          {format(new Date(), "EEEE, d MMMM yyyy")} · Auction Trading Dashboard — live figures from your records
        </p>
      </div>

      {summary.isLoading ? <LoadingState /> : summary.isError ? <EmptyState message="Could not load trading summary." /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {statCards.map((card) => (
              <Card key={card.label}>
                <CardContent className="pt-6">
                  <div className="flex h-10 w-10 items-center justify-center rounded-control bg-mint text-forest">
                    <card.icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <p className="mt-3 text-xs font-medium uppercase tracking-wide text-secondary">{card.label}</p>
                  <p className="mt-1 text-2xl font-bold text-forest">{card.value}</p>
                  <p className="mt-1 text-xs text-secondary">{card.sub}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-base">Recent Purchases</CardTitle></CardHeader>
              <CardContent>
                {(summary.data?.recentPurchases.length ?? 0) === 0 ? <EmptyState message="No purchases yet." /> : (
                  <ul className="divide-y divide-line">
                    {summary.data!.recentPurchases.map((purchase) => (
                      <li key={purchase.id} className="flex items-center justify-between py-3 text-sm">
                        <span className="font-medium text-ink">{vehicleOf(purchase)?.internalId} · {vehicleOf(purchase)?.make} {vehicleOf(purchase)?.model}</span>
                        <span className="text-secondary">{purchase.source === "AUCTION" ? "Auction" : "Local"} · {formatJpy(purchase.totalAcquisitionCost)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <Link className="mt-3 inline-block text-sm font-medium text-primary hover:underline" to="/admin/auction-purchases">Record a purchase →</Link>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Recent Sales</CardTitle></CardHeader>
              <CardContent>
                {(summary.data?.recentSales.length ?? 0) === 0 ? <EmptyState message="No sales yet." /> : (
                  <ul className="divide-y divide-line">
                    {summary.data!.recentSales.map((sale) => (
                      <li key={sale.id} className="flex items-center justify-between py-3 text-sm">
                        <span className="font-medium text-ink">{vehicleOf(sale)?.internalId} · {vehicleOf(sale)?.make} {vehicleOf(sale)?.model}</span>
                        <ProfitBadge profitLoss={sale.profitLoss} />
                      </li>
                    ))}
                  </ul>
                )}
                <Link className="mt-3 inline-block text-sm font-medium text-primary hover:underline" to="/admin/profit-loss">View profit &amp; loss →</Link>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Vehicles Currently in Stock</CardTitle></CardHeader>
              <CardContent>
                {(summary.data?.vehiclesInStock.length ?? 0) === 0 ? <EmptyState message="No vehicles in stock." /> : (
                  <ul className="divide-y divide-line">
                    {summary.data!.vehiclesInStock.map((vehicle) => (
                      <li key={vehicle.id} className="flex items-center justify-between py-3 text-sm">
                        <span className="font-medium text-ink">{vehicle.internalId} · {vehicle.make} {vehicle.model} {vehicle.year}</span>
                        <VehicleStatusBadge status={vehicle.status} />
                      </li>
                    ))}
                  </ul>
                )}
                <Link className="mt-3 inline-block text-sm font-medium text-primary hover:underline" to="/admin/inventory">Open inventory →</Link>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Monthly Trend</CardTitle></CardHeader>
              <CardContent><MonthlyBars /></CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
