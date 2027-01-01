import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { ApiError } from "@/lib/api";
import { formatJpy } from "../calculations";
import { tradingService } from "../services/tradingService";
import type { Payment } from "../types";
import { num, today } from "../calculations";
import { ConfirmDialog, EmptyState, Field, MoneyField, TextField } from "./shared";

export function PaymentPanel({ kind, transactionId, payments, outstanding, onChanged }: {
  kind: "purchase" | "sale"; transactionId: string; payments: Payment[];
  outstanding: number; onChanged: () => void;
}) {
  const [form, setForm] = useState({ amount: "", paymentDate: today(), method: "BANK_TRANSFER", reference: "" });
  const [busy, setBusy] = useState(false);
  const [reverseTarget, setReverseTarget] = useState<Payment | null>(null);
  const set = (key: string) => (value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  async function addPayment() {
    if (num(form.amount) <= 0) { toast.error("Enter a payment amount."); return; }
    if (num(form.amount) > outstanding) { toast.error(`Amount exceeds outstanding ${formatJpy(outstanding)}.`); return; }
    setBusy(true);
    try {
      const body = {
        amount: num(form.amount), paymentDate: form.paymentDate, method: form.method,
        reference: form.reference, notes: "",
        idempotencyKey: `${kind}-${transactionId}-${form.paymentDate}-${num(form.amount)}-${Date.now()}`,
        ...(kind === "purchase" ? { purchaseId: transactionId } : { saleId: transactionId }),
      };
      if (kind === "purchase") await tradingService.createPurchasePayment(body);
      else await tradingService.createSalePayment(body);
      toast.success("Payment recorded.");
      setForm((prev) => ({ ...prev, amount: "", reference: "" }));
      onChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not record payment.");
    } finally { setBusy(false); }
  }

  async function reverse() {
    if (!reverseTarget) return;
    setBusy(true);
    try {
      if (kind === "purchase") await tradingService.reversePurchasePayment(reverseTarget.id, "Reversed by administrator");
      else await tradingService.reverseSalePayment(reverseTarget.id, "Reversed by administrator");
      toast.success("Payment reversed. Original record kept for audit.");
      setReverseTarget(null);
      onChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not reverse payment.");
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <h4 className="text-sm font-semibold text-forest">Payments · Outstanding {formatJpy(outstanding)}</h4>
      {payments.length === 0 ? <EmptyState message="No payments recorded yet." /> : (
        <ul className="divide-y divide-line">
          {payments.map((payment) => (
            <li key={payment.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <span>
                <strong className={payment.status === "REVERSED" ? "text-secondary line-through" : "text-ink"}>
                  {formatJpy(payment.amount)}
                </strong>
                <span className="text-secondary"> · {new Date(payment.paymentDate).toLocaleDateString()} · {payment.method === "CASH" ? "Cash" : "Bank Transfer"}{payment.reference ? ` · ${payment.reference}` : ""}</span>
                {payment.status === "REVERSED" && <span className="ml-2 text-xs font-medium text-danger">REVERSED</span>}
              </span>
              {payment.status === "POSTED" && (
                <Button variant="ghost" size="sm" onClick={() => setReverseTarget(payment)}>Reverse</Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {outstanding > 0 && (
        <div className="grid gap-3 rounded-control bg-pale p-4 sm:grid-cols-2 lg:grid-cols-4">
          <MoneyField label={kind === "purchase" ? "Payment Amount" : "Amount Received"} value={form.amount} onChange={set("amount")} />
          <TextField label="Payment Date" type="date" value={form.paymentDate} onChange={set("paymentDate")} />
          <Field label="Method">
            <Select value={form.method} onChange={(e) => set("method")(e.target.value)}>
              <option value="BANK_TRANSFER">Bank Transfer</option><option value="CASH">Cash</option>
            </Select>
          </Field>
          <TextField label="Reference" value={form.reference} onChange={set("reference")} />
          <div className="sm:col-span-2 lg:col-span-4">
            <Button onClick={addPayment} disabled={busy}>{busy ? "Saving…" : "Record Payment"}</Button>
          </div>
        </div>
      )}
      {reverseTarget && (
        <ConfirmDialog
          title="Reverse this payment?"
          message={`The ${formatJpy(reverseTarget.amount)} payment will be marked REVERSED and balances recalculated. The original record is kept for audit and is never deleted.`}
          confirmLabel="Reverse Payment" busy={busy}
          onCancel={() => setReverseTarget(null)} onConfirm={reverse}
        />
      )}
    </div>
  );
}
