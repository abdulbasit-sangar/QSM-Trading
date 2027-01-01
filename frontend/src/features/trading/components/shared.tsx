import { X } from "lucide-react";
import type { ReactNode } from "react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatJpy } from "../calculations";
import type { PaymentStatus } from "../types";

export function Field({ label, required, children, hint }: { label: string; required?: boolean; children: ReactNode; hint?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink">{label}{required ? <span className="text-danger"> *</span> : null}</span>
      {children}
      {hint ? <span className="block text-xs text-secondary">{hint}</span> : null}
    </label>
  );
}

export function TextField(props: {
  label: string; value: string; onChange: (value: string) => void;
  required?: boolean; type?: string; placeholder?: string; hint?: string;
}) {
  return (
    <Field label={props.label} required={props.required} hint={props.hint}>
      <Input type={props.type ?? "text"} value={props.value} placeholder={props.placeholder}
        onChange={(event) => props.onChange(event.target.value)} />
    </Field>
  );
}

export function MoneyField(props: { label: string; value: string; onChange: (value: string) => void; required?: boolean }) {
  const numeric = Number(props.value || 0);
  return (
    <Field label={`${props.label} (¥)`} required={props.required}
      hint={props.value ? formatJpy(Number.isNaN(numeric) ? 0 : numeric) : undefined}>
      <Input type="number" min={0} step={1} inputMode="numeric" value={props.value}
        onChange={(event) => props.onChange(event.target.value)} />
    </Field>
  );
}

export function SectionCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
      </CardContent>
    </Card>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  if (status === "PAID") return <StatusBadge tone="success">Fully Paid</StatusBadge>;
  if (status === "PARTIALLY_PAID") return <StatusBadge tone="warning">Partially Paid</StatusBadge>;
  return <StatusBadge tone="danger">Unpaid</StatusBadge>;
}

export function ProfitBadge({ profitLoss }: { profitLoss: number }) {
  if (profitLoss > 0) return <StatusBadge tone="success">Profit {formatJpy(profitLoss)}</StatusBadge>;
  if (profitLoss < 0) return <StatusBadge tone="danger">Loss {formatJpy(profitLoss)}</StatusBadge>;
  return <StatusBadge tone="neutral">Break-even ¥0</StatusBadge>;
}

export function VehicleStatusBadge({ status }: { status: string }) {
  const tone = status === "SOLD" ? "info" : status === "IN_STOCK" ? "success"
    : status === "RESERVED" ? "warning" : status === "CANCELLED" ? "danger" : "neutral";
  return <StatusBadge tone={tone}>{status.replace("_", " ")}</StatusBadge>;
}

export function Modal({ title, onClose, children, wide }: {
  title: string; onClose: () => void; children: ReactNode; wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-forest-deep/50 p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`my-6 w-full rounded-card bg-surface shadow-xl ${wide ? "max-w-5xl" : "max-w-2xl"}`}>
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h3 className="text-base font-semibold text-forest">{title}</h3>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close dialog"><X aria-hidden="true" /></Button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel, busy, onCancel, onConfirm }: {
  title: string; message: string; confirmLabel: string; busy?: boolean;
  onCancel: () => void; onConfirm: () => void;
}) {
  return (
    <Modal title={title} onClose={onCancel}>
      <p className="text-sm leading-relaxed text-secondary">{message}</p>
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button variant="destructive" onClick={onConfirm} disabled={busy}>{busy ? "Working…" : confirmLabel}</Button>
      </div>
    </Modal>
  );
}

export function Pagination({ page, totalPages, total, onPage }: {
  page: number; totalPages: number; total: number; onPage: (page: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
      <p className="text-xs text-secondary">{total} record{total === 1 ? "" : "s"} · Page {page} of {totalPages}</p>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
        <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>Next</Button>
      </div>
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return <p className="py-10 text-center text-sm text-secondary">{message}</p>;
}
export function LoadingState() {
  return <p className="py-10 text-center text-sm text-secondary" role="status">Loading…</p>;
}

export function DataTable({ headers, children }: { headers: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs uppercase tracking-wide text-secondary">
            {headers.map((header) => <th key={header} className="px-3 py-3 font-semibold">{header}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
