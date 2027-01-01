export type PurchaseSource = "AUCTION" | "LOCAL_MARKET";
export type SaleChannel = "AUCTION" | "LOCAL_MARKET";
export type VehicleStatus = "PURCHASED" | "IN_STOCK" | "RESERVED" | "SOLD" | "CANCELLED";
export type PaymentStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID";

export interface Vehicle {
  id: string; internalId: string; vin: string; make: string; model: string; year: number;
  grade: string; engineCc: number | null; fuelType: string; transmission: string;
  mileageKm: number | null; exteriorColor: string; steeringSide: string; notes: string;
  status: VehicleStatus; purchaseSource: PurchaseSource;
  currentLocation: string; locationDescription: string; createdAt: string;
}
export interface Purchase {
  id: string; vehicle: Vehicle | string; source: PurchaseSource; purchaseDate: string;
  sellerName: string; sellerContact: string; auctionHouse: string; auctionLocation: string;
  auctionLotNumber: string; auctionReference: string; auctionType: string; auctionSheetGrade: string;
  basePrice: number; buyerFee: number; commission: number; relatedCharges: number;
  transportationCost: number; otherExpenses: number; purchaseTax: number;
  totalAcquisitionCost: number; amountPaid: number; outstandingBalance: number;
  paymentStatus: PaymentStatus; notes: string; createdAt: string;
  payments?: Payment[];
}
export interface Sale {
  id: string; vehicle: Vehicle | string; purchase: Purchase | string; channel: SaleChannel;
  saleDate: string; buyerName: string; buyerContact: string; auctionHouse: string;
  auctionLocation: string; auctionLotNumber: string; auctionReference: string;
  grossPrice: number; sellerCommission: number; sellingFees: number; otherExpenses: number;
  totalSellingExpenses: number; netProceeds: number; profitLoss: number;
  profitMarginPercent: number | null; profitStatus: "PROFIT" | "LOSS" | "BREAK_EVEN";
  amountReceived: number; outstandingBalance: number; paymentStatus: PaymentStatus;
  status: "ACTIVE" | "CANCELLED"; notes: string; createdAt: string;
  payments?: Payment[];
}
export interface Payment {
  id: string; amount: number; paymentDate: string; method: "CASH" | "BANK_TRANSFER";
  reference: string; notes: string; status: "POSTED" | "REVERSED";
  reversalReason: string; createdAt: string;
}
export interface Paged<T> { items: T[]; pagination: { page: number; limit: number; total: number; totalPages: number }; }
export interface ProfitLossRow {
  saleId: string; vehicleId: string; vin: string; make: string; model: string; year: number;
  purchaseSource: PurchaseSource; purchaseDate: string; purchasePrice: number;
  totalAcquisitionCost: number; purchasePaymentStatus: PaymentStatus;
  sellingChannel: SaleChannel; saleDate: string; grossPrice: number;
  totalSellingExpenses: number; netProceeds: number; profitLoss: number;
  profitMarginPercent: number | null; profitStatus: string;
  amountReceived: number; outstandingReceivable: number; salePaymentStatus: PaymentStatus;
}
export interface TradingSummary {
  cards: Record<string, number>;
  vehicleStatusCounts: Record<string, number>;
  sourceVsChannel: Array<{ purchaseSource: string; sellingChannel: string; count: number; profitLoss: number }>;
  bestPerforming: Sale[]; soldAtLoss: Sale[];
  recentPurchases: Purchase[]; recentSales: Sale[]; vehiclesInStock: Vehicle[];
}
