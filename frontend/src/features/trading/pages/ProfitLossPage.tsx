import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatJpy } from "../calculations";
import { DataTable, EmptyState, LoadingState, Pagination, PaymentStatusBadge, ProfitBadge } from "../components/shared";
import { tradingService } from "../services/tradingService";

export function ProfitLossPage() {
  const [filters, setFilters] = useState({ search: "", source: "", channel: "", profitStatus: "", paymentStatus: "", from: "", to: "" });
  const [page, setPage] = useState(1);
  const set = (key: string) => (value: string) => { setFilters((prev) => ({ ...prev, [key]: value })); setPage(1); };
  const query = useQuery({
    queryKey: ["profit-loss", filters, page],
    queryFn: () => tradingService.profitLoss({ ...filters, page, limit: 20 }),
  });
  const totals = query.data?.totals;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-forest">Profit &amp; Loss</h2>
        <p className="text-sm text-secondary">
          Realized profit per sold vehicle. Cash received and outstanding receivables are shown separately — unpaid amounts are never counted as cash.
        </p>
      </div>

      {totals && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Vehicles Sold", String(totals.vehiclesSold ?? 0)],
            ["Realized Profit / Loss", formatJpy(totals.realizedProfitLoss ?? 0)],
            ["Cash Received", formatJpy(totals.cashReceived ?? 0)],
            ["Outstanding Receivables", formatJpy(totals.outstandingReceivables ?? 0)],
          ].map(([label, value]) => (
            <Card key={label}><CardContent className="pt-6">
              <p className="text-xs font-medium uppercase tracking-wide text-secondary">{label}</p>
              <p className="mt-1 text-2xl font-bold text-forest">{value}</p>
            </CardContent></Card>
          ))}
        </div>
      )}

      <Card><CardContent className="pt-6">
        <div className="mb-4 flex flex-wrap gap-3">
          <Input className="max-w-xs" placeholder="Search VIN, ID, make, model…" value={filters.search}
            onChange={(e) => set("search")(e.target.value)} aria-label="Search profit loss" />
          <Select className="max-w-[190px]" value={filters.source} onChange={(e) => set("source")(e.target.value)} aria-label="Purchase source">
            <option value="">All purchase sources</option><option value="AUCTION">Auction Purchase</option><option value="LOCAL_MARKET">Local Purchase</option>
          </Select>
          <Select className="max-w-[190px]" value={filters.channel} onChange={(e) => set("channel")(e.target.value)} aria-label="Selling channel">
            <option value="">All selling channels</option><option value="AUCTION">Auction Sale</option><option value="LOCAL_MARKET">Local Sale</option>
          </Select>
          <Select className="max-w-[170px]" value={filters.profitStatus} onChange={(e) => set("profitStatus")(e.target.value)} aria-label="Profit status">
            <option value="">Profit &amp; loss</option><option value="PROFIT">Profit only</option><option value="LOSS">Loss only</option><option value="BREAK_EVEN">Break-even</option>
          </Select>
          <Select className="max-w-[190px]" value={filters.paymentStatus} onChange={(e) => set("paymentStatus")(e.target.value)} aria-label="Payment status">
            <option value="">All payment statuses</option><option value="UNPAID">Unpaid</option><option value="PARTIALLY_PAID">Partially Paid</option><option value="PAID">Fully Paid</option>
          </Select>
          <Input className="max-w-[170px]" type="date" value={filters.from} onChange={(e) => set("from")(e.target.value)} aria-label="From date" />
          <Input className="max-w-[170px]" type="date" value={filters.to} onChange={(e) => set("to")(e.target.value)} aria-label="To date" />
        </div>

        {query.isLoading ? <LoadingState /> : query.isError ? <EmptyState message="Could not load profit and loss." />
          : (query.data?.items.length ?? 0) === 0 ? <EmptyState message="No sold vehicles match these filters." /> : (
          <>
            <DataTable headers={["Vehicle", "Purchase", "Acquisition Cost", "Sale", "Gross", "Net Proceeds", "Profit / Loss", "Margin", "Received", "Outstanding", "Payment"]}>
              {query.data!.items.map((row) => (
                <tr key={row.saleId} className="border-b border-line/60 hover:bg-pale/60">
                  <td className="px-3 py-3 font-medium text-ink">{row.vehicleId} · {row.make} {row.model}<br /><span className="text-xs text-secondary">{row.vin}</span></td>
                  <td className="px-3 py-3">{row.purchaseSource === "AUCTION" ? "Auction" : "Local"}<br /><span className="text-xs text-secondary">{new Date(row.purchaseDate).toLocaleDateString()}</span></td>
                  <td className="px-3 py-3">{formatJpy(row.totalAcquisitionCost)}</td>
                  <td className="px-3 py-3">{row.sellingChannel === "AUCTION" ? "Auction" : "Local"}<br /><span className="text-xs text-secondary">{new Date(row.saleDate).toLocaleDateString()}</span></td>
                  <td className="px-3 py-3">{formatJpy(row.grossPrice)}</td>
                  <td className="px-3 py-3 font-medium">{formatJpy(row.netProceeds)}</td>
                  <td className="px-3 py-3"><ProfitBadge profitLoss={row.profitLoss} /></td>
                  <td className="px-3 py-3">{row.profitMarginPercent === null ? "—" : `${row.profitMarginPercent}%`}</td>
                  <td className="px-3 py-3">{formatJpy(row.amountReceived)}</td>
                  <td className="px-3 py-3">{formatJpy(row.outstandingReceivable)}</td>
                  <td className="px-3 py-3"><PaymentStatusBadge status={row.salePaymentStatus} /></td>
                </tr>
              ))}
            </DataTable>
            <Pagination page={query.data!.pagination.page} totalPages={query.data!.pagination.totalPages}
              total={query.data!.pagination.total} onPage={setPage} />
          </>
        )}
        {query.data?.formula && <p className="mt-4 rounded-control bg-pale px-4 py-3 text-xs leading-relaxed text-secondary">{query.data.formula}</p>}
      </CardContent></Card>
    </div>
  );
}
