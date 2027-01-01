import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ApiError } from "@/lib/api";
import { formatJpy } from "../calculations";
import { PaymentPanel } from "../components/PaymentPanel";
import { SaleForm } from "../components/SaleForm";
import { ConfirmDialog, DataTable, EmptyState, LoadingState, Modal, Pagination, PaymentStatusBadge, ProfitBadge } from "../components/shared";
import { tradingService } from "../services/tradingService";
import type { Sale, Vehicle } from "../types";

const vehicleOf = (sale: Sale) => sale.vehicle as Vehicle;

export function SalesPage({ kind }: { kind: "auction" | "local" }) {
  const title = kind === "auction" ? "Auction Sales" : "Local Sales";
  const [search, setSearch] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();

  const list = useQuery({
    queryKey: ["sales", kind, search, paymentStatus, page],
    queryFn: () => tradingService.sales(kind, { search, paymentStatus, page, limit: 20 }),
  });
  const detail = useQuery({
    queryKey: ["sale-detail", kind, detailId],
    queryFn: () => tradingService.sale(kind, detailId as string),
    enabled: Boolean(detailId),
  });
  const refresh = () => { void queryClient.invalidateQueries(); };

  async function cancelSale() {
    if (!detailId) return;
    setBusy(true);
    try {
      await tradingService.cancelSale(kind, detailId, "Cancelled by administrator");
      toast.success("Sale cancelled. Vehicle returned to stock.");
      setCancelling(false);
      setDetailId(null);
      refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not cancel sale.");
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-forest">{title}</h2>
          <p className="text-sm text-secondary">
            {kind === "auction" ? "Stock sold through Japanese auctions, with net proceeds and realized profit/loss." : "Stock sold directly in the Japanese local market."}
          </p>
        </div>
        <Button onClick={() => setCreating(true)}><Plus aria-hidden="true" /> New {kind === "auction" ? "Auction" : "Local"} Sale</Button>
      </div>

      <Card><CardContent className="pt-6">
        <div className="mb-4 flex flex-wrap gap-3">
          <Input className="max-w-sm" placeholder="Search VIN, ID, make, model…" value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search sales" />
          <Select className="max-w-[200px]" value={paymentStatus} aria-label="Payment status filter"
            onChange={(e) => { setPaymentStatus(e.target.value); setPage(1); }}>
            <option value="">All payment statuses</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PARTIALLY_PAID">Partially Paid</option>
            <option value="PAID">Fully Paid</option>
          </Select>
        </div>
        {list.isLoading ? <LoadingState /> : list.isError ? <EmptyState message="Could not load sales." />
          : (list.data?.items.length ?? 0) === 0 ? <EmptyState message="No sales yet. Sell a vehicle from stock." /> : (
          <>
            <DataTable headers={["Vehicle", "VIN", kind === "auction" ? "Auction House" : "Buyer", "Date", "Gross Price", "Net Proceeds", "Profit / Loss", "Received", "Status", ""]}>
              {list.data!.items.map((sale) => (
                <tr key={sale.id} className="border-b border-line/60 hover:bg-pale/60">
                  <td className="px-3 py-3 font-medium text-ink">{vehicleOf(sale)?.internalId} · {vehicleOf(sale)?.make} {vehicleOf(sale)?.model} {vehicleOf(sale)?.year}</td>
                  <td className="px-3 py-3 text-secondary">{vehicleOf(sale)?.vin}</td>
                  <td className="px-3 py-3">{kind === "auction" ? sale.auctionHouse : sale.buyerName}</td>
                  <td className="px-3 py-3">{new Date(sale.saleDate).toLocaleDateString()}</td>
                  <td className="px-3 py-3">{formatJpy(sale.grossPrice)}</td>
                  <td className="px-3 py-3 font-medium">{formatJpy(sale.netProceeds)}</td>
                  <td className="px-3 py-3"><ProfitBadge profitLoss={sale.profitLoss} /></td>
                  <td className="px-3 py-3">{formatJpy(sale.amountReceived)}</td>
                  <td className="px-3 py-3"><PaymentStatusBadge status={sale.paymentStatus} /></td>
                  <td className="px-3 py-3"><Button variant="ghost" size="sm" onClick={() => setDetailId(sale.id)}>Details</Button></td>
                </tr>
              ))}
            </DataTable>
            <Pagination page={list.data!.pagination.page} totalPages={list.data!.pagination.totalPages}
              total={list.data!.pagination.total} onPage={setPage} />
          </>
        )}
      </CardContent></Card>

      {creating && (
        <Modal wide title={`New ${title.slice(0, -1)}`} onClose={() => setCreating(false)}>
          <SaleForm kind={kind} onCancel={() => setCreating(false)}
            onSaved={() => { setCreating(false); refresh(); }} />
        </Modal>
      )}
      {detailId && detail.data && (
        <Modal wide title={`${vehicleOf(detail.data)?.internalId} · ${vehicleOf(detail.data)?.make} ${vehicleOf(detail.data)?.model}`} onClose={() => setDetailId(null)}>
          <div className="space-y-5">
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-secondary">VIN</dt><dd className="font-medium">{vehicleOf(detail.data)?.vin}</dd></div>
              <div><dt className="text-secondary">Gross Selling Price</dt><dd className="font-medium">{formatJpy(detail.data.grossPrice)}</dd></div>
              <div><dt className="text-secondary">Selling Expenses</dt><dd className="font-medium">{formatJpy(detail.data.totalSellingExpenses)}</dd></div>
              <div><dt className="text-secondary">Net Proceeds</dt><dd className="font-bold text-forest">{formatJpy(detail.data.netProceeds)}</dd></div>
              <div><dt className="text-secondary">Profit / Loss</dt><dd><ProfitBadge profitLoss={detail.data.profitLoss} /></dd></div>
              <div><dt className="text-secondary">Margin</dt><dd className="font-medium">{detail.data.profitMarginPercent === null ? "—" : `${detail.data.profitMarginPercent}%`}</dd></div>
            </dl>
            <PaymentPanel kind="sale" transactionId={detail.data.id}
              payments={detail.data.payments ?? []} outstanding={detail.data.outstandingBalance}
              onChanged={refresh} />
            <div className="border-t border-line pt-4">
              <Button variant="destructive" onClick={() => setCancelling(true)}>Cancel This Sale</Button>
              <p className="mt-2 text-xs text-secondary">Controlled reversal: received payments must be reversed first. The vehicle returns to stock and history is preserved.</p>
            </div>
          </div>
        </Modal>
      )}
      {cancelling && (
        <ConfirmDialog title="Cancel this sale?"
          message="The sale will be marked CANCELLED, the vehicle returns to IN STOCK, and the full history stays for audit. This cannot be done while received payments exist."
          confirmLabel="Cancel Sale" busy={busy}
          onCancel={() => setCancelling(false)} onConfirm={cancelSale} />
      )}
    </div>
  );
}
