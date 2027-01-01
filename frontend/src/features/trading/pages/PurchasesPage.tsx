import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatJpy } from "../calculations";
import { PaymentPanel } from "../components/PaymentPanel";
import { PurchaseForm } from "../components/PurchaseForm";
import { DataTable, EmptyState, LoadingState, Modal, Pagination, PaymentStatusBadge } from "../components/shared";
import { tradingService } from "../services/tradingService";
import type { Purchase, Vehicle } from "../types";

const vehicleOf = (purchase: Purchase) => purchase.vehicle as Vehicle;

export function PurchasesPage({ kind }: { kind: "auction" | "local" }) {
  const title = kind === "auction" ? "Auction Purchases" : "Local Purchases";
  const [search, setSearch] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const list = useQuery({
    queryKey: ["purchases", kind, search, paymentStatus, page],
    queryFn: () => tradingService.purchases(kind, { search, paymentStatus, page, limit: 20 }),
  });
  const detail = useQuery({
    queryKey: ["purchase-detail", kind, detailId],
    queryFn: () => tradingService.purchase(kind, detailId as string),
    enabled: Boolean(detailId),
  });
  const refresh = () => { void queryClient.invalidateQueries(); };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-forest">{title}</h2>
          <p className="text-sm text-secondary">
            {kind === "auction" ? "Vehicles bought from Japanese auctions, with itemized acquisition costs." : "Vehicles bought from local Japanese sellers and dealers."}
          </p>
        </div>
        <Button onClick={() => setCreating(true)}><Plus aria-hidden="true" /> New {kind === "auction" ? "Auction" : "Local"} Purchase</Button>
      </div>

      <Card><CardContent className="pt-6">
        <div className="mb-4 flex flex-wrap gap-3">
          <Input className="max-w-sm" placeholder="Search VIN, ID, make, model…" value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search purchases" />
          <Select className="max-w-[200px]" value={paymentStatus} aria-label="Payment status filter"
            onChange={(e) => { setPaymentStatus(e.target.value); setPage(1); }}>
            <option value="">All payment statuses</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PARTIALLY_PAID">Partially Paid</option>
            <option value="PAID">Fully Paid</option>
          </Select>
        </div>
        {list.isLoading ? <LoadingState /> : list.isError ? <EmptyState message="Could not load purchases." />
          : (list.data?.items.length ?? 0) === 0 ? <EmptyState message="No purchases yet. Record the first one." /> : (
          <>
            <DataTable headers={["Vehicle", "VIN", kind === "auction" ? "Auction House" : "Seller", "Date", "Total Cost", "Paid", "Outstanding", "Status", ""]}>
              {list.data!.items.map((purchase) => (
                <tr key={purchase.id} className="border-b border-line/60 hover:bg-pale/60">
                  <td className="px-3 py-3 font-medium text-ink">{vehicleOf(purchase)?.internalId} · {vehicleOf(purchase)?.make} {vehicleOf(purchase)?.model} {vehicleOf(purchase)?.year}</td>
                  <td className="px-3 py-3 text-secondary">{vehicleOf(purchase)?.vin}</td>
                  <td className="px-3 py-3">{kind === "auction" ? purchase.auctionHouse : purchase.sellerName}</td>
                  <td className="px-3 py-3">{new Date(purchase.purchaseDate).toLocaleDateString()}</td>
                  <td className="px-3 py-3 font-medium">{formatJpy(purchase.totalAcquisitionCost)}</td>
                  <td className="px-3 py-3">{formatJpy(purchase.amountPaid)}</td>
                  <td className="px-3 py-3">{formatJpy(purchase.outstandingBalance)}</td>
                  <td className="px-3 py-3"><PaymentStatusBadge status={purchase.paymentStatus} /></td>
                  <td className="px-3 py-3"><Button variant="ghost" size="sm" onClick={() => setDetailId(purchase.id)}>Details</Button></td>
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
          <PurchaseForm kind={kind} onCancel={() => setCreating(false)}
            onSaved={() => { setCreating(false); refresh(); }} />
        </Modal>
      )}
      {detailId && detail.data && (
        <Modal wide title={`${vehicleOf(detail.data)?.internalId} · ${vehicleOf(detail.data)?.make} ${vehicleOf(detail.data)?.model}`} onClose={() => setDetailId(null)}>
          <div className="space-y-5">
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-secondary">VIN</dt><dd className="font-medium">{vehicleOf(detail.data)?.vin}</dd></div>
              <div><dt className="text-secondary">{kind === "auction" ? "Winning Bid" : "Purchase Price"}</dt><dd className="font-medium">{formatJpy(detail.data.basePrice)}</dd></div>
              <div><dt className="text-secondary">Fees & Charges</dt><dd className="font-medium">{formatJpy(detail.data.buyerFee + detail.data.commission + detail.data.relatedCharges + detail.data.purchaseTax)}</dd></div>
              <div><dt className="text-secondary">Transportation</dt><dd className="font-medium">{formatJpy(detail.data.transportationCost)}</dd></div>
              <div><dt className="text-secondary">Other Expenses</dt><dd className="font-medium">{formatJpy(detail.data.otherExpenses)}</dd></div>
              <div><dt className="text-secondary">Total Acquisition Cost</dt><dd className="font-bold text-forest">{formatJpy(detail.data.totalAcquisitionCost)}</dd></div>
            </dl>
            <PaymentPanel kind="purchase" transactionId={detail.data.id}
              payments={detail.data.payments ?? []} outstanding={detail.data.outstandingBalance}
              onChanged={refresh} />
          </div>
        </Modal>
      )}
    </div>
  );
}
