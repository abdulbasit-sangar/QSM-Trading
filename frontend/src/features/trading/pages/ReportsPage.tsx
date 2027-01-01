import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatJpy } from "../calculations";
import { EmptyState, LoadingState, ProfitBadge } from "../components/shared";
import { tradingService } from "../services/tradingService";
import type { Sale, Vehicle } from "../types";

export function MonthlyBars() {
  const query = useQuery({ queryKey: ["monthly-trading"], queryFn: () => tradingService.monthly() });
  if (query.isLoading) return <LoadingState />;
  const months = query.data?.months ?? [];
  const max = Math.max(1, ...months.map((m) => Math.max(m.purchaseCost, m.salesRevenue)));
  return (
    <div className="space-y-2">
      {months.map((month) => (
        <div key={month.month} className="grid grid-cols-[72px_1fr_auto] items-center gap-3 text-xs">
          <span className="font-medium text-secondary">{month.month}</span>
          <div className="space-y-1">
            <div className="h-2.5 rounded-full bg-mint" style={{ width: `${Math.max(2, (month.purchaseCost / max) * 100)}%` }} title={`Purchases ${formatJpy(month.purchaseCost)}`} />
            <div className="h-2.5 rounded-full bg-primary" style={{ width: `${Math.max(2, (month.salesRevenue / max) * 100)}%` }} title={`Sales ${formatJpy(month.salesRevenue)}`} />
          </div>
          <span className="text-secondary">{month.purchases} bought · {month.sales} sold · {formatJpy(month.profitLoss)}</span>
        </div>
      ))}
      <p className="pt-1 text-xs text-secondary"><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-mint" />Purchase cost <span className="mx-1 inline-block h-2.5 w-2.5 rounded-full bg-primary" />Sales revenue</p>
    </div>
  );
}

export function ReportsPage() {
  const summary = useQuery({ queryKey: ["trading-summary"], queryFn: () => tradingService.summary() });
  const cards = summary.data?.cards ?? {};
  const vehicleOf = (sale: Sale) => sale.vehicle as Vehicle;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-forest">Auction Reports</h2>
        <p className="text-sm text-secondary">Live figures calculated from purchase, sale and payment records.</p>
      </div>
      {summary.isLoading ? <LoadingState /> : summary.isError ? <EmptyState message="Could not load reports." /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Total Purchased", String(cards.totalPurchased ?? 0)],
              ["Total Sold", String(cards.totalSold ?? 0)],
              ["Stock Value (Acquisition)", formatJpy(cards.stockAcquisitionValue ?? 0)],
              ["Realized Profit / Loss", formatJpy(cards.realizedProfitLoss ?? 0)],
              ["Sales Revenue (Gross)", formatJpy(cards.totalSalesRevenue ?? 0)],
              ["Cash Received", formatJpy(cards.cashReceived ?? 0)],
              ["Outstanding Receivables", formatJpy(cards.outstandingReceivables ?? 0)],
              ["Outstanding Payables", formatJpy(cards.outstandingPayables ?? 0)],
            ].map(([label, value]) => (
              <Card key={label}><CardContent className="pt-6">
                <p className="text-xs font-medium uppercase tracking-wide text-secondary">{label}</p>
                <p className="mt-1 text-2xl font-bold text-forest">{value}</p>
              </CardContent></Card>
            ))}
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-base">Monthly Purchase &amp; Sales Trend</CardTitle></CardHeader>
              <CardContent><MonthlyBars /></CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Purchase Source vs Selling Channel</CardTitle></CardHeader>
              <CardContent>
                {(summary.data?.sourceVsChannel.length ?? 0) === 0 ? <EmptyState message="No sales yet." /> : (
                  <ul className="divide-y divide-line">
                    {summary.data!.sourceVsChannel.map((row) => (
                      <li key={`${row.purchaseSource}-${row.sellingChannel}`} className="flex items-center justify-between py-3 text-sm">
                        <span className="font-medium text-ink">
                          {row.purchaseSource === "AUCTION" ? "Auction" : "Local"} Purchase → {row.sellingChannel === "AUCTION" ? "Auction" : "Local"} Sale
                        </span>
                        <span className="flex items-center gap-3 text-secondary">{row.count} vehicles <ProfitBadge profitLoss={row.profitLoss} /></span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Best Performing Vehicles</CardTitle></CardHeader>
              <CardContent>
                {(summary.data?.bestPerforming.length ?? 0) === 0 ? <EmptyState message="No profitable sales yet." /> : (
                  <ul className="divide-y divide-line">
                    {summary.data!.bestPerforming.map((sale) => (
                      <li key={sale.id} className="flex items-center justify-between py-3 text-sm">
                        <span className="font-medium text-ink">{vehicleOf(sale)?.internalId} · {vehicleOf(sale)?.make} {vehicleOf(sale)?.model}</span>
                        <ProfitBadge profitLoss={sale.profitLoss} />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Vehicles Sold at a Loss</CardTitle></CardHeader>
              <CardContent>
                {(summary.data?.soldAtLoss.length ?? 0) === 0 ? <EmptyState message="No loss sales. Good trading." /> : (
                  <ul className="divide-y divide-line">
                    {summary.data!.soldAtLoss.map((sale) => (
                      <li key={sale.id} className="flex items-center justify-between py-3 text-sm">
                        <span className="font-medium text-ink">{vehicleOf(sale)?.internalId} · {vehicleOf(sale)?.make} {vehicleOf(sale)?.model}</span>
                        <ProfitBadge profitLoss={sale.profitLoss} />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
