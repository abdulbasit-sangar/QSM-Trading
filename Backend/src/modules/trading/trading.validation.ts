import { z } from "zod";

const money = z.number().int("Amount must be whole JPY").min(0).max(10_000_000_000);
const moneyDefault = money.default(0);
const text = (max: number) => z.string().trim().max(max).default("");
const date = z.coerce.date();

export const vehicleInputSchema = z.object({
  vin: z.string().trim().min(5, "VIN/chassis number is required").max(32),
  make: z.string().trim().min(1, "Make is required").max(80),
  model: z.string().trim().min(1, "Model is required").max(80),
  year: z.number().int().min(1950).max(2100),
  grade: text(40),
  engineCc: z.number().int().min(0).max(20000).nullable().default(null),
  fuelType: text(40),
  transmission: text(40),
  mileageKm: z.number().int().min(0).nullable().default(null),
  exteriorColor: text(60),
  steeringSide: z.enum(["RIGHT", "LEFT", ""]).default(""),
  notes: text(2000),
  currentLocation: z.enum(["AUCTION_YARD", "QSM_YARD", "EXTERNAL_STORAGE", "OTHER"]).default("QSM_YARD"),
  locationDescription: text(200),
}).strict();

export const createVehicleSchema = vehicleInputSchema.extend({
  purchaseSource: z.enum(["AUCTION", "LOCAL_MARKET"]),
}).strict();

export const updateVehicleSchema = vehicleInputSchema.partial().omit({ vin: true }).extend({
  status: z.enum(["IN_STOCK", "RESERVED", "CANCELLED"]).optional(),
}).strict();

const purchaseCosts = {
  basePrice: money,
  buyerFee: moneyDefault, commission: moneyDefault, relatedCharges: moneyDefault,
  transportationCost: moneyDefault, otherExpenses: moneyDefault, purchaseTax: moneyDefault,
};

export const createPurchaseSchema = z.object({
  vehicleId: z.string().trim().min(1).optional(),
  vehicle: vehicleInputSchema.optional(),
  purchaseDate: date,
  sellerName: text(120), sellerContact: text(200),
  auctionHouse: text(120), auctionLocation: text(120), auctionLotNumber: text(60),
  auctionReference: text(80), auctionType: text(80), auctionSheetGrade: text(40),
  ...purchaseCosts,
  notes: text(2000),
  initialPayment: z.object({
    amount: money.min(1), paymentDate: date,
    method: z.enum(["CASH", "BANK_TRANSFER"]), reference: text(120), notes: text(1000),
  }).strict().optional(),
}).strict().refine((v) => Boolean(v.vehicleId) !== Boolean(v.vehicle), {
  message: "Provide either vehicleId or vehicle details, not both",
});

export const updatePurchaseSchema = z.object({
  purchaseDate: date.optional(),
  sellerName: text(120).optional(), sellerContact: text(200).optional(),
  auctionHouse: text(120).optional(), auctionLocation: text(120).optional(),
  auctionLotNumber: text(60).optional(), auctionReference: text(80).optional(),
  auctionType: text(80).optional(), auctionSheetGrade: text(40).optional(),
  basePrice: money.optional(), buyerFee: money.optional(), commission: money.optional(),
  relatedCharges: money.optional(), transportationCost: money.optional(),
  otherExpenses: money.optional(), purchaseTax: money.optional(),
  notes: text(2000).optional(),
}).strict();

export const createSaleSchema = z.object({
  vehicleId: z.string().trim().min(1, "Vehicle is required"),
  saleDate: date,
  buyerName: text(120), buyerContact: text(200),
  auctionHouse: text(120), auctionLocation: text(120), auctionLotNumber: text(60),
  auctionReference: text(80),
  grossPrice: money,
  sellerCommission: moneyDefault, sellingFees: moneyDefault, otherExpenses: moneyDefault,
  notes: text(2000),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
  initialPayment: z.object({
    amount: money.min(1), paymentDate: date,
    method: z.enum(["CASH", "BANK_TRANSFER"]), reference: text(120), notes: text(1000),
  }).strict().optional(),
}).strict();

export const createPaymentSchema = z.object({
  purchaseId: z.string().trim().min(1).optional(),
  saleId: z.string().trim().min(1).optional(),
  amount: money.min(1, "Payment amount must be at least ¥1"),
  paymentDate: date,
  method: z.enum(["CASH", "BANK_TRANSFER"]),
  reference: text(120), notes: text(1000),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
}).strict();

export const reversalSchema = z.object({ reason: z.string().trim().min(3).max(500) }).strict();
export const cancelSaleSchema = z.object({ reason: z.string().trim().min(3).max(500) }).strict();

// Manual input types (instead of z.infer) keep cross-module type checking
// fast; the schemas above remain the runtime authority.
export interface InitialPaymentInput {
  amount: number; paymentDate: Date; method: "CASH" | "BANK_TRANSFER";
  reference: string; notes: string;
}
export interface VehicleInput {
  vin: string; make: string; model: string; year: number; grade: string;
  engineCc: number | null; fuelType: string; transmission: string;
  mileageKm: number | null; exteriorColor: string; steeringSide: "RIGHT" | "LEFT" | "";
  notes: string; currentLocation: "AUCTION_YARD" | "QSM_YARD" | "EXTERNAL_STORAGE" | "OTHER";
  locationDescription: string;
}
export interface CreatePurchaseInput {
  vehicleId?: string; vehicle?: VehicleInput; purchaseDate: Date;
  sellerName: string; sellerContact: string; auctionHouse: string; auctionLocation: string;
  auctionLotNumber: string; auctionReference: string; auctionType: string; auctionSheetGrade: string;
  basePrice: number; buyerFee: number; commission: number; relatedCharges: number;
  transportationCost: number; otherExpenses: number; purchaseTax: number;
  notes: string; initialPayment?: InitialPaymentInput;
}
export interface CreateSaleInput {
  vehicleId: string; saleDate: Date; buyerName: string; buyerContact: string;
  auctionHouse: string; auctionLocation: string; auctionLotNumber: string; auctionReference: string;
  grossPrice: number; sellerCommission: number; sellingFees: number; otherExpenses: number;
  notes: string; idempotencyKey?: string; initialPayment?: InitialPaymentInput;
}
export interface CreatePaymentInput {
  purchaseId?: string; saleId?: string; amount: number; paymentDate: Date;
  method: "CASH" | "BANK_TRANSFER"; reference: string; notes: string; idempotencyKey?: string;
}
