/* eslint-disable @typescript-eslint/no-explicit-any -- dynamic Mongoose documents; fully-typed schemas make tsc run out of memory in this project, runtime validation is via Zod + Mongoose validators. */
import { Schema, model, type Model } from "mongoose";

export const VEHICLE_STATUSES = ["PURCHASED", "IN_STOCK", "RESERVED", "SOLD", "CANCELLED"] as const;
export type VehicleStatus = (typeof VEHICLE_STATUSES)[number];
export const PURCHASE_SOURCES = ["AUCTION", "LOCAL_MARKET"] as const;
export type PurchaseSource = (typeof PURCHASE_SOURCES)[number];
export const SALE_CHANNELS = ["AUCTION", "LOCAL_MARKET"] as const;
export type SaleChannel = (typeof SALE_CHANNELS)[number];
export const PAYMENT_STATUSES = ["UNPAID", "PARTIALLY_PAID", "PAID"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const PAYMENT_METHODS = ["CASH", "BANK_TRANSFER"] as const;
export const VEHICLE_LOCATIONS = ["AUCTION_YARD", "QSM_YARD", "EXTERNAL_STORAGE", "OTHER"] as const;

const money = { type: Number, required: true, min: 0, validate: { validator: Number.isInteger, message: "Amounts must be whole JPY" } };
const moneyDefault = { ...money, default: 0 };
const adminRef = { type: Schema.Types.ObjectId, ref: "Admin", required: true };

export function normalizeVin(vin: string): string {
  return vin.trim().replace(/[\s-]+/g, "").toUpperCase();
}

const vehicleSchema = new Schema<any>({
  internalId: { type: String, required: true, unique: true, index: true },
  vin: { type: String, required: true, unique: true, index: true, maxlength: 32 },
  make: { type: String, required: true, trim: true, maxlength: 80, index: true },
  model: { type: String, required: true, trim: true, maxlength: 80, index: true },
  year: { type: Number, required: true, min: 1950, max: 2100 },
  grade: { type: String, trim: true, maxlength: 40, default: "" },
  engineCc: { type: Number, min: 0, max: 20000, default: null },
  fuelType: { type: String, trim: true, maxlength: 40, default: "" },
  transmission: { type: String, trim: true, maxlength: 40, default: "" },
  mileageKm: { type: Number, min: 0, default: null },
  exteriorColor: { type: String, trim: true, maxlength: 60, default: "" },
  steeringSide: { type: String, enum: ["RIGHT", "LEFT", ""], default: "" },
  notes: { type: String, trim: true, maxlength: 2000, default: "" },
  status: { type: String, enum: VEHICLE_STATUSES, required: true, default: "IN_STOCK", index: true },
  purchaseSource: { type: String, enum: PURCHASE_SOURCES, required: true, index: true },
  currentLocation: { type: String, enum: VEHICLE_LOCATIONS, default: "QSM_YARD" },
  locationDescription: { type: String, trim: true, maxlength: 200, default: "" },
  createdBy: adminRef,
}, { timestamps: true, strict: true });
vehicleSchema.index({ status: 1, createdAt: -1 });

const purchaseSchema = new Schema<any>({
  vehicle: { type: Schema.Types.ObjectId, ref: "Vehicle", required: true, unique: true, index: true },
  source: { type: String, enum: PURCHASE_SOURCES, required: true, index: true },
  purchaseDate: { type: Date, required: true, index: true },
  sellerName: { type: String, trim: true, maxlength: 120, default: "" },
  sellerContact: { type: String, trim: true, maxlength: 200, default: "" },
  auctionHouse: { type: String, trim: true, maxlength: 120, default: "", index: true },
  auctionLocation: { type: String, trim: true, maxlength: 120, default: "" },
  auctionLotNumber: { type: String, trim: true, maxlength: 60, default: "" },
  auctionReference: { type: String, trim: true, maxlength: 80, default: "" },
  auctionType: { type: String, trim: true, maxlength: 80, default: "" },
  auctionSheetGrade: { type: String, trim: true, maxlength: 40, default: "" },
  basePrice: money,
  buyerFee: moneyDefault,
  commission: moneyDefault,
  relatedCharges: moneyDefault,
  transportationCost: moneyDefault,
  otherExpenses: moneyDefault,
  purchaseTax: moneyDefault,
  totalAcquisitionCost: money,
  amountPaid: moneyDefault,
  outstandingBalance: money,
  paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: "UNPAID", index: true },
  notes: { type: String, trim: true, maxlength: 2000, default: "" },
  createdBy: adminRef,
}, { timestamps: true, strict: true });
purchaseSchema.index({ source: 1, purchaseDate: -1 });

const saleSchema = new Schema<any>({
  vehicle: { type: Schema.Types.ObjectId, ref: "Vehicle", required: true, index: true },
  purchase: { type: Schema.Types.ObjectId, ref: "Purchase", required: true, index: true },
  channel: { type: String, enum: SALE_CHANNELS, required: true, index: true },
  saleDate: { type: Date, required: true, index: true },
  buyerName: { type: String, trim: true, maxlength: 120, default: "" },
  buyerContact: { type: String, trim: true, maxlength: 200, default: "" },
  auctionHouse: { type: String, trim: true, maxlength: 120, default: "", index: true },
  auctionLocation: { type: String, trim: true, maxlength: 120, default: "" },
  auctionLotNumber: { type: String, trim: true, maxlength: 60, default: "" },
  auctionReference: { type: String, trim: true, maxlength: 80, default: "" },
  grossPrice: money,
  sellerCommission: moneyDefault,
  sellingFees: moneyDefault,
  otherExpenses: moneyDefault,
  totalSellingExpenses: money,
  netProceeds: { type: Number, required: true, validate: { validator: Number.isInteger, message: "Whole JPY" } },
  profitLoss: { type: Number, required: true, validate: { validator: Number.isInteger, message: "Whole JPY" } },
  profitMarginPercent: { type: Number, default: null },
  profitStatus: { type: String, enum: ["PROFIT", "LOSS", "BREAK_EVEN"], required: true, index: true },
  amountReceived: moneyDefault,
  outstandingBalance: money,
  paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: "UNPAID", index: true },
  status: { type: String, enum: ["ACTIVE", "CANCELLED"], default: "ACTIVE", index: true },
  idempotencyKey: { type: String, maxlength: 128, default: null },
  cancelledBy: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
  cancelledAt: { type: Date, default: null },
  cancellationReason: { type: String, trim: true, maxlength: 500, default: "" },
  notes: { type: String, trim: true, maxlength: 2000, default: "" },
  createdBy: adminRef,
}, { timestamps: true, strict: true });
saleSchema.index({ vehicle: 1 }, { unique: true, partialFilterExpression: { status: "ACTIVE" }, name: "one_active_sale_per_vehicle" });
saleSchema.index({ idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } }, name: "sale_idempotency_key" });
saleSchema.index({ channel: 1, saleDate: -1 });

function paymentSchemaFields(refName: string) {
  return {
    [refName]: { type: Schema.Types.ObjectId, required: true, index: true },
    amount: { ...money, min: 1 },
    paymentDate: { type: Date, required: true, index: true },
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    reference: { type: String, trim: true, maxlength: 120, default: "" },
    notes: { type: String, trim: true, maxlength: 1000, default: "" },
    status: { type: String, enum: ["POSTED", "REVERSED"], default: "POSTED", index: true },
    idempotencyKey: { type: String, maxlength: 128, default: null },
    reversedBy: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    reversedAt: { type: Date, default: null },
    reversalReason: { type: String, trim: true, maxlength: 500, default: "" },
    createdBy: adminRef,
  };
}
const purchasePaymentSchema = new Schema<any>(paymentSchemaFields("purchase"), { timestamps: true, strict: true });
purchasePaymentSchema.index({ idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } }, name: "purchase_payment_idempotency_key" });
const salePaymentSchema = new Schema<any>(paymentSchemaFields("sale"), { timestamps: true, strict: true });
salePaymentSchema.index({ idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } }, name: "sale_payment_idempotency_key" });

const vehicleHistorySchema = new Schema<any>({
  vehicle: { type: Schema.Types.ObjectId, ref: "Vehicle", required: true, index: true },
  event: { type: String, required: true, maxlength: 60, index: true },
  fromStatus: { type: String, default: null },
  toStatus: { type: String, default: null },
  description: { type: String, trim: true, maxlength: 1000, default: "" },
  metadata: { type: Schema.Types.Mixed, default: {} },
  createdBy: adminRef,
}, { timestamps: true, strict: true });
vehicleHistorySchema.index({ vehicle: 1, createdAt: -1 });

const counterSchema = new Schema<any>({
  _id: { type: String, required: true },
  sequence: { type: Number, required: true, default: 0 },
}, { strict: true });

function cachedModel<T>(key: string, name: string, schema: Schema<any>): Model<T> {
  const store = globalThis as Record<string, unknown>;
  const existing = store[key] as Model<T> | undefined;
  if (existing) return existing;
  const created = model(name, schema) as unknown as Model<T>;
  store[key] = created;
  return created;
}

export const Vehicle: Model<any> = cachedModel<any>("__qsmVehicleModel", "Vehicle", vehicleSchema);
export const Purchase: Model<any> = cachedModel<any>("__qsmPurchaseModel", "Purchase", purchaseSchema);
export const Sale: Model<any> = cachedModel<any>("__qsmSaleModel", "Sale", saleSchema);
export const PurchasePayment: Model<any> = cachedModel<any>("__qsmPurchasePaymentModel", "PurchasePayment", purchasePaymentSchema);
export const SalePayment: Model<any> = cachedModel<any>("__qsmSalePaymentModel", "SalePayment", salePaymentSchema);
export const VehicleHistory: Model<any> = cachedModel<any>("__qsmVehicleHistoryModel", "VehicleHistory", vehicleHistorySchema);
export const Counter: Model<any> = cachedModel<any>("__qsmCounterModel", "Counter", counterSchema);

export async function nextVehicleInternalId(session?: import("mongoose").ClientSession): Promise<string> {
  const counter = await Counter.findOneAndUpdate(
    { _id: "vehicle" },
    { $inc: { sequence: 1 } },
    { upsert: true, returnDocument: "after", session },
  ).lean();
  return `QSM-${String(counter?.sequence ?? 1).padStart(6, "0")}`;
}
