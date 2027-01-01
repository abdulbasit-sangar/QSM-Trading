import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { ApiError } from "@/lib/api";
import { acquisitionTotal, formatJpy, normalizeVin } from "../calculations";
import { tradingService } from "../services/tradingService";
import { num, today } from "../calculations";
import { Field, MoneyField, SectionCard, TextField } from "./shared";

export function PurchaseForm({ kind, onSaved, onCancel }: {
  kind: "auction" | "local"; onSaved: () => void; onCancel: () => void;
}) {
  const [form, setForm] = useState<Record<string, string>>({
    purchaseDate: today(), currentLocation: kind === "auction" ? "AUCTION_YARD" : "QSM_YARD",
    steeringSide: "RIGHT", paymentDate: today(), paymentMethod: "BANK_TRANSFER",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (key: string) => (value: string) => setForm((prev) => ({ ...prev, [key]: value }));
  const total = acquisitionTotal({
    basePrice: num(form.basePrice ?? ""), buyerFee: num(form.buyerFee ?? ""),
    commission: num(form.commission ?? ""), relatedCharges: num(form.relatedCharges ?? ""),
    transportationCost: num(form.transportationCost ?? ""), otherExpenses: num(form.otherExpenses ?? ""),
    purchaseTax: num(form.purchaseTax ?? ""),
  });

  async function submit() {
    setError("");
    if (!form.vin?.trim() || !form.make?.trim() || !form.model?.trim() || !form.year) {
      setError("VIN, make, model and year are required.");
      return;
    }
    if (kind === "auction" && !form.auctionHouse?.trim()) { setError("Auction house is required."); return; }
    if (kind === "local" && !form.sellerName?.trim()) { setError("Seller name is required."); return; }
    if (num(form.initialPayment ?? "") > total) { setError("Initial payment exceeds total acquisition cost."); return; }
    setBusy(true);
    try {
      await tradingService.createPurchase(kind, {
        vehicle: {
          vin: normalizeVin(form.vin), make: form.make, model: form.model, year: num(form.year),
          grade: form.grade ?? "", engineCc: form.engineCc ? num(form.engineCc) : null,
          fuelType: form.fuelType ?? "", transmission: form.transmission ?? "",
          mileageKm: form.mileageKm ? num(form.mileageKm) : null,
          exteriorColor: form.exteriorColor ?? "", steeringSide: form.steeringSide ?? "RIGHT",
          notes: form.vehicleNotes ?? "", currentLocation: form.currentLocation ?? "QSM_YARD",
          locationDescription: form.locationDescription ?? "",
        },
        purchaseDate: form.purchaseDate,
        sellerName: form.sellerName ?? "", sellerContact: form.sellerContact ?? "",
        auctionHouse: form.auctionHouse ?? "", auctionLocation: form.auctionLocation ?? "",
        auctionLotNumber: form.auctionLotNumber ?? "", auctionReference: form.auctionReference ?? "",
        auctionType: form.auctionType ?? "", auctionSheetGrade: form.auctionSheetGrade ?? "",
        basePrice: num(form.basePrice ?? ""), buyerFee: num(form.buyerFee ?? ""),
        commission: num(form.commission ?? ""), relatedCharges: num(form.relatedCharges ?? ""),
        transportationCost: num(form.transportationCost ?? ""), otherExpenses: num(form.otherExpenses ?? ""),
        purchaseTax: num(form.purchaseTax ?? ""), notes: form.notes ?? "",
        ...(num(form.initialPayment ?? "") > 0 ? {
          initialPayment: {
            amount: num(form.initialPayment ?? ""), paymentDate: form.paymentDate,
            method: form.paymentMethod, reference: form.paymentReference ?? "", notes: "",
          },
        } : {}),
      });
      toast.success(kind === "auction" ? "Auction purchase recorded." : "Local purchase recorded.");
      onSaved();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Could not save purchase.";
      setError(message);
      toast.error(message);
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-5">
      <SectionCard title="1. Vehicle Information">
        <TextField label="VIN / Chassis Number" required value={form.vin ?? ""} onChange={set("vin")} placeholder="e.g. JTDBR32E81000001" hint="Must be unique across QSM Trading" />
        <TextField label="Make" required value={form.make ?? ""} onChange={set("make")} placeholder="Toyota" />
        <TextField label="Model" required value={form.model ?? ""} onChange={set("model")} placeholder="Corolla" />
        <TextField label="Year" required type="number" value={form.year ?? ""} onChange={set("year")} />
        <TextField label="Grade" value={form.grade ?? ""} onChange={set("grade")} />
        <TextField label="Engine Capacity (CC)" type="number" value={form.engineCc ?? ""} onChange={set("engineCc")} />
        <TextField label="Fuel Type" value={form.fuelType ?? ""} onChange={set("fuelType")} placeholder="Petrol / Hybrid / Diesel" />
        <TextField label="Transmission" value={form.transmission ?? ""} onChange={set("transmission")} placeholder="Automatic / Manual" />
        <TextField label="Mileage (km)" type="number" value={form.mileageKm ?? ""} onChange={set("mileageKm")} />
        <TextField label="Exterior Color" value={form.exteriorColor ?? ""} onChange={set("exteriorColor")} />
        <Field label="Steering Side">
          <Select value={form.steeringSide ?? "RIGHT"} onChange={(e) => set("steeringSide")(e.target.value)}>
            <option value="RIGHT">Right</option><option value="LEFT">Left</option><option value="">Not specified</option>
          </Select>
        </Field>
        <TextField label="Vehicle Notes" value={form.vehicleNotes ?? ""} onChange={set("vehicleNotes")} />
      </SectionCard>

      <SectionCard title={kind === "auction" ? "2. Auction Information" : "2. Local Purchase Information"}>
        <TextField label="Purchase Date" required type="date" value={form.purchaseDate ?? ""} onChange={set("purchaseDate")} />
        {kind === "auction" ? (<>
          <TextField label="Auction House" required value={form.auctionHouse ?? ""} onChange={set("auctionHouse")} placeholder="USS Tokyo" />
          <TextField label="Auction Location" value={form.auctionLocation ?? ""} onChange={set("auctionLocation")} />
          <TextField label="Lot Number" value={form.auctionLotNumber ?? ""} onChange={set("auctionLotNumber")} />
          <TextField label="Auction Reference" value={form.auctionReference ?? ""} onChange={set("auctionReference")} />
          <TextField label="Auction Type" value={form.auctionType ?? ""} onChange={set("auctionType")} />
          <TextField label="Auction Sheet Grade" value={form.auctionSheetGrade ?? ""} onChange={set("auctionSheetGrade")} />
        </>) : (<>
          <TextField label="Seller Name" required value={form.sellerName ?? ""} onChange={set("sellerName")} />
          <TextField label="Seller Contact / Reference" value={form.sellerContact ?? ""} onChange={set("sellerContact")} />
        </>)}
      </SectionCard>

      <SectionCard title="3. Purchase Costs">
        <MoneyField label={kind === "auction" ? "Winning Bid Price" : "Purchase Price"} required value={form.basePrice ?? ""} onChange={set("basePrice")} />
        {kind === "auction" && <MoneyField label="Auction Buyer Fee" value={form.buyerFee ?? ""} onChange={set("buyerFee")} />}
        {kind === "auction" && <MoneyField label="Auction Commission" value={form.commission ?? ""} onChange={set("commission")} />}
        {kind === "auction" && <MoneyField label="Auction-Related Charges" value={form.relatedCharges ?? ""} onChange={set("relatedCharges")} />}
        <MoneyField label="Transportation Cost" value={form.transportationCost ?? ""} onChange={set("transportationCost")} />
        <MoneyField label="Other Direct Expenses" value={form.otherExpenses ?? ""} onChange={set("otherExpenses")} />
        <MoneyField label="Purchase Tax / Charges" value={form.purchaseTax ?? ""} onChange={set("purchaseTax")} />
        <div className="rounded-control bg-mint px-4 py-3">
          <p className="text-xs font-medium text-secondary">Total Acquisition Cost</p>
          <p className="text-xl font-bold text-forest" aria-label="Total acquisition cost">{formatJpy(total)}</p>
        </div>
      </SectionCard>

      <SectionCard title="4. Payment Information (optional now)">
        <MoneyField label="Initial Payment" value={form.initialPayment ?? ""} onChange={set("initialPayment")} />
        <TextField label="Payment Date" type="date" value={form.paymentDate ?? ""} onChange={set("paymentDate")} />
        <Field label="Payment Method">
          <Select value={form.paymentMethod ?? "BANK_TRANSFER"} onChange={(e) => set("paymentMethod")(e.target.value)}>
            <option value="BANK_TRANSFER">Bank Transfer</option><option value="CASH">Cash</option>
          </Select>
        </Field>
        <TextField label="Payment Reference" value={form.paymentReference ?? ""} onChange={set("paymentReference")} />
        <div className="rounded-control bg-pale px-4 py-3">
          <p className="text-xs font-medium text-secondary">Outstanding After Initial Payment</p>
          <p className="text-lg font-bold text-forest">{formatJpy(Math.max(0, total - num(form.initialPayment ?? "")))}</p>
        </div>
      </SectionCard>

      <SectionCard title="5. Current Location & Notes">
        <Field label="Current Location">
          <Select value={form.currentLocation ?? "QSM_YARD"} onChange={(e) => set("currentLocation")(e.target.value)}>
            <option value="AUCTION_YARD">Auction Yard</option>
            <option value="QSM_YARD">QSM Yard</option>
            <option value="EXTERNAL_STORAGE">External Storage</option>
            <option value="OTHER">Other</option>
          </Select>
        </Field>
        <TextField label="Location Description" value={form.locationDescription ?? ""} onChange={set("locationDescription")} />
        <TextField label="Purchase Notes" value={form.notes ?? ""} onChange={set("notes")} />
      </SectionCard>

      {error && <p className="rounded-control bg-danger/10 px-4 py-3 text-sm font-medium text-danger" role="alert">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-secondary">Review: total acquisition cost <strong className="text-forest">{formatJpy(total)}</strong> will be verified by the server.</p>
        <div className="flex gap-3">
          <Button variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? "Saving…" : "Save Purchase"}</Button>
        </div>
      </div>
    </div>
  );
}
