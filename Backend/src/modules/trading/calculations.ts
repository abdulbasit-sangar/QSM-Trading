import type { PaymentStatus } from "../../models/trading.js";

/** All money is integer JPY. Backend is authoritative; frontend mirrors for preview only. */
export interface AcquisitionCosts {
  basePrice: number; buyerFee?: number; commission?: number; relatedCharges?: number;
  transportationCost?: number; otherExpenses?: number; purchaseTax?: number;
}
export function totalAcquisitionCost(c: AcquisitionCosts): number {
  return c.basePrice + (c.buyerFee ?? 0) + (c.commission ?? 0) + (c.relatedCharges ?? 0)
    + (c.transportationCost ?? 0) + (c.otherExpenses ?? 0) + (c.purchaseTax ?? 0);
}
export interface SellingCosts { grossPrice: number; sellerCommission?: number; sellingFees?: number; otherExpenses?: number; }
export function saleFigures(c: SellingCosts, acquisitionCost: number) {
  const totalSellingExpenses = (c.sellerCommission ?? 0) + (c.sellingFees ?? 0) + (c.otherExpenses ?? 0);
  const netProceeds = c.grossPrice - totalSellingExpenses;
  const profitLoss = netProceeds - acquisitionCost;
  const profitMarginPercent = netProceeds === 0 ? null : Math.round((profitLoss / netProceeds) * 10000) / 100;
  const profitStatus = profitLoss > 0 ? "PROFIT" : profitLoss < 0 ? "LOSS" : "BREAK_EVEN";
  return { totalSellingExpenses, netProceeds, profitLoss, profitMarginPercent, profitStatus } as const;
}
export function paymentStatus(total: number, paid: number): PaymentStatus {
  if (paid <= 0) return total <= 0 ? "PAID" : "UNPAID";
  return paid >= total ? "PAID" : "PARTIALLY_PAID";
}
