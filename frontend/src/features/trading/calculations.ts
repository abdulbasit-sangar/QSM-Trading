/** Display-preview mirror of the backend calculation service. Backend remains authoritative. */
export function formatJpy(value: number): string {
  return `¥${Math.round(value).toLocaleString("en-US")}`;
}
export function acquisitionTotal(c: {
  basePrice: number; buyerFee?: number; commission?: number; relatedCharges?: number;
  transportationCost?: number; otherExpenses?: number; purchaseTax?: number;
}): number {
  return c.basePrice + (c.buyerFee ?? 0) + (c.commission ?? 0) + (c.relatedCharges ?? 0)
    + (c.transportationCost ?? 0) + (c.otherExpenses ?? 0) + (c.purchaseTax ?? 0);
}
export function salePreview(grossPrice: number, sellerCommission: number, sellingFees: number, otherExpenses: number, acquisitionCost: number) {
  const totalSellingExpenses = sellerCommission + sellingFees + otherExpenses;
  const netProceeds = grossPrice - totalSellingExpenses;
  const profitLoss = netProceeds - acquisitionCost;
  const profitMarginPercent = netProceeds === 0 ? null : Math.round((profitLoss / netProceeds) * 10000) / 100;
  const profitStatus = profitLoss > 0 ? "PROFIT" : profitLoss < 0 ? "LOSS" : "BREAK_EVEN";
  return { totalSellingExpenses, netProceeds, profitLoss, profitMarginPercent, profitStatus };
}
export function normalizeVin(vin: string): string {
  return vin.trim().replace(/[\s-]+/g, "").toUpperCase();
}

export function num(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.trunc(parsed) : 0;
}
export function today(): string {
  return new Date().toISOString().slice(0, 10);
}
