import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ApiError } from "@/lib/api";
import { formatJpy, salePreview } from "../calculations";
import { tradingService } from "../services/tradingService";
import type { Purchase } from "../types";
import { num, today } from "../calculations";
import { Field, MoneyField, ProfitBadge, SectionCard, TextField } from "./shared";

export function SaleForm({ kind, onSaved, onCancel }: {
  kind: "auction" | "local"; onSaved: () => void; onCancel: () => void;
}) {
  const [search, setSearch] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [form, setForm] = useState<Record<string, string>>({
    saleDate: today(), paymentDate: today(), paymentMethod: "BANK_TRANSFER",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const set = (key: string) => (value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const vehiclesQuery = useQuery({
    queryKey: ["available-vehicles", search],
    queryFn: () => tradingService.vehicles({ available: "true", search, limit: 50 }),
  });
  const detailQuery = useQuery({
    queryKey: ["vehicle-detail", vehicleId],
    queryFn: () => tradingService.vehicle(vehicleId),
    enabled: Boolean(vehicleId),
  });
  const purchase = detailQuery.data?.purchase as Purchase | null | undefined;
  const acquisitionCost = purchase?.totalAcquisitionCost ?? 0;
  const preview = useMemo(() => salePreview(
    num(form.grossPrice ?? ""), num(form.sellerCommission ?? ""),
    num(form.sellingFees ?? ""), num(form.otherExpenses ?? ""), acquisitionCost,
  ), [form, acquisitionCost]);

  async function submit() {
    setError("");
    if (!vehicleId) { setError("Select a vehicle from available stock."); return; }
    if (kind === "auction" && !form.auctionHouse?.trim()) { setError("Auction house is required."); return; }
    if (kind === "local" && !form.buyerName?.trim()) { setError("Buyer name is required."); return; }
    if (!confirming) { setConfirming(true); return; }
    setBusy(true);
    try {
      await tradingService.createSale(kind, {
        vehicleId, saleDate: form.saleDate,
        buyerName: form.buyerName ?? "", buyerContact: form.buyerContact ?? "",
        auctionHouse: form.auctionHouse ?? "", auctionLocation: form.auctionLocation ?? "",
        auctionLotNumber: form.auctionLotNumber ?? "", auctionReference: form.auctionReference ?? "",
        grossPrice: num(form.grossPrice ?? ""), sellerCommission: num(form.sellerCommission ?? ""),
        sellingFees: num(form.sellingFees ?? ""), otherExpenses: num(form.otherExpenses ?? ""),
        notes: form.notes ?? "",
        idempotencyKey: `sale-${vehicleId}-${form.saleDate}-${num(form.grossPrice ?? "")}`,
        ...(num(form.initialPayment ?? "") > 0 ? {
          initialPayment: {
            amount: num(form.initialPayment ?? ""), paymentDate: form.paymentDate,
            method: form.paymentMethod, reference: form.paymentReference ?? "", notes: "",
          },
        } : {}),
      });
      toast.success(kind === "auction" ? "Auction sale recorded." : "Local sale recorded.");
      onSaved();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Could not save sale.";
      setError(message);
      toast.error(message);
      setConfirming(false);
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-5">
      <SectionCard title="1. Vehicle Selection">
        <Field label="Search Stock (VIN, ID, make, model)">
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search available vehicles…" />
        </Field>
        <Field label="Available Vehicle" required>
          <Select value={vehicleId} onChange={(e) => { setVehicleId(e.target.value); setConfirming(false); }}>
            <option value="">Select vehicle…</option>
            {(vehiclesQuery.data?.items ?? []).map((vehicle) => (
              <option key={vehicle.id} value={vehicle.id}>
                {vehicle.internalId} · {vehicle.make} {vehicle.model} {vehicle.year} · {vehicle.vin}
              </option>
            ))}
          </Select>
        </Field>
        {detailQuery.data && (
          <div className="rounded-control bg-pale px-4 py-3 text-sm">
            <p><strong className="text-forest">{detailQuery.data.internalId}</strong> · VIN {detailQuery.data.vin}</p>
            <p className="text-secondary">Purchased via {detailQuery.data.purchaseSource === "AUCTION" ? "Auction" : "Local Market"}</p>
            <p className="mt-1">Total acquisition cost: <strong className="text-forest">{formatJpy(acquisitionCost)}</strong></p>
          </div>
        )}
      </SectionCard>

      <SectionCard title={kind === "auction" ? "2. Auction Selling Information" : "2. Local Selling Information"}>
        <TextField label="Sale Date" required type="date" value={form.saleDate ?? ""} onChange={set("saleDate")} />
        {kind === "auction" ? (<>
          <TextField label="Auction House" required value={form.auctionHouse ?? ""} onChange={set("auctionHouse")} placeholder="USS Nagoya" />
          <TextField label="Auction Location" value={form.auctionLocation ?? ""} onChange={set("auctionLocation")} />
          <TextField label="Lot Number" value={form.auctionLotNumber ?? ""} onChange={set("auctionLotNumber")} />
          <TextField label="Auction Reference" value={form.auctionReference ?? ""} onChange={set("auctionReference")} />
        </>) : (<>
          <TextField label="Buyer Name" required value={form.buyerName ?? ""} onChange={set("buyerName")} />
          <TextField label="Buyer Contact / Reference" value={form.buyerContact ?? ""} onChange={set("buyerContact")} />
        </>)}
        <MoneyField label={kind === "auction" ? "Winning Selling Price" : "Selling Price"} required value={form.grossPrice ?? ""} onChange={set("grossPrice")} />
      </SectionCard>

      <SectionCard title="3. Selling Expenses">
        {kind === "auction" && <MoneyField label="Auction Seller Commission" value={form.sellerCommission ?? ""} onChange={set("sellerCommission")} />}
        {kind === "auction" && <MoneyField label="Auction Selling Fees" value={form.sellingFees ?? ""} onChange={set("sellingFees")} />}
        <MoneyField label="Other Direct Selling Expenses" value={form.otherExpenses ?? ""} onChange={set("otherExpenses")} />
        <TextField label="Sale Notes" value={form.notes ?? ""} onChange={set("notes")} />
      </SectionCard>

      <SectionCard title="4. Payment Information (optional now)">
        <MoneyField label="Initial Amount Received" value={form.initialPayment ?? ""} onChange={set("initialPayment")} />
        <TextField label="Payment Date" type="date" value={form.paymentDate ?? ""} onChange={set("paymentDate")} />
        <Field label="Payment Method">
          <Select value={form.paymentMethod ?? "BANK_TRANSFER"} onChange={(e) => set("paymentMethod")(e.target.value)}>
            <option value="BANK_TRANSFER">Bank Transfer</option><option value="CASH">Cash</option>
          </Select>
        </Field>
        <TextField label="Payment Reference" value={form.paymentReference ?? ""} onChange={set("paymentReference")} />
      </SectionCard>

      <SectionCard title="5. Profit / Loss Preview">
        <div className="rounded-control bg-pale px-4 py-3">
          <p className="text-xs text-secondary">Net Sale Proceeds</p>
          <p className="text-lg font-bold text-forest">{formatJpy(preview.netProceeds)}</p>
        </div>
        <div className="rounded-control bg-pale px-4 py-3">
          <p className="text-xs text-secondary">Total Acquisition Cost</p>
          <p className="text-lg font-bold text-forest">{formatJpy(acquisitionCost)}</p>
        </div>
        <div className="rounded-control bg-mint px-4 py-3">
          <p className="text-xs text-secondary">Estimated Profit / Loss</p>
          <div className="mt-1 flex items-center gap-2">
            <ProfitBadge profitLoss={preview.profitLoss} />
            {preview.profitMarginPercent !== null && (
              <span className="text-sm font-medium text-forest">{preview.profitMarginPercent}% margin</span>
            )}
          </div>
        </div>
      </SectionCard>

      {error && <p className="rounded-control bg-danger/10 px-4 py-3 text-sm font-medium text-danger" role="alert">{error}</p>}
      {confirming && (
        <p className="rounded-control bg-warning/15 px-4 py-3 text-sm font-medium text-amber-900" role="status">
          Confirm this sale: net proceeds {formatJpy(preview.netProceeds)}, profit/loss {formatJpy(preview.profitLoss)}.
          The vehicle will be marked SOLD. Click “Confirm Sale” to save.
        </p>
      )}
      <div className="flex justify-end gap-3">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button onClick={submit} disabled={busy}>{busy ? "Saving…" : confirming ? "Confirm Sale" : "Review & Save Sale"}</Button>
      </div>
    </div>
  );
}
