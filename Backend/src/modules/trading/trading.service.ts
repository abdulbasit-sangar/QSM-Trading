/* eslint-disable @typescript-eslint/no-explicit-any -- dynamic Mongoose documents; fully-typed schemas make tsc run out of memory in this project, runtime validation is via Zod + Mongoose validators. */
import mongoose, { Types } from "mongoose";
import { AuditLog } from "../../models/AuditLog.js";
import {
  Purchase, PurchasePayment, Sale, SalePayment, Vehicle, VehicleHistory,
  nextVehicleInternalId, normalizeVin,
  type PurchaseSource, type SaleChannel,
} from "../../models/trading.js";
import { AppError } from "../../utils/AppError.js";
import { paymentStatus, saleFigures, totalAcquisitionCost } from "./calculations.js";
import type { CreatePaymentInput, CreatePurchaseInput, CreateSaleInput } from "./trading.validation.js";

type Doc = Record<string, any>;
export interface Actor { id: string; adminName: string; }

export function present(doc: Doc | null): Doc | null {
  if (!doc) return null;
  const { _id, __v, ...rest } = doc;
  const out: Doc = { id: String(_id), ...rest };
  for (const key of Object.keys(out)) {
    if (out[key] instanceof Types.ObjectId) out[key] = String(out[key]);
    else if (out[key] && typeof out[key] === "object" && !(out[key] instanceof Date) && !Array.isArray(out[key]) && out[key]._id) {
      out[key] = present(out[key]);
    }
  }
  return out;
}
const presentMany = (docs: Doc[]): Doc[] => docs.map((d) => present(d) as Doc);

async function audit(actor: Actor, event: string, metadata: Doc, session?: mongoose.ClientSession) {
  await (AuditLog as any).create([{ admin: actor.id, event, metadata }], { session });
}
async function history(vehicleId: unknown, actor: Actor, event: string, description: string, extra: Doc = {}, session?: mongoose.ClientSession) {
  await VehicleHistory.create([{ vehicle: vehicleId, event, description, createdBy: actor.id, ...extra }], { session });
}
function duplicateVinError(vin: string): AppError {
  return new AppError(409, "DUPLICATE_VIN", `VIN/chassis number ${vin} is already registered in QSM Trading.`);
}
function isDup(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === 11000;
}
function objectId(id: string, label: string): Types.ObjectId {
  if (!Types.ObjectId.isValid(id)) throw new AppError(400, "INVALID_ID", `${label} is invalid.`);
  return new Types.ObjectId(id);
}

export interface ListQuery { page?: number; limit?: number; search?: string; sort?: string; [key: string]: unknown; }
function paging(q: ListQuery) {
  const page = Math.max(1, Number(q.page ?? 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(q.limit ?? 20) || 20));
  return { page, limit, skip: (page - 1) * limit };
}
function sortSpec(q: ListQuery, allowed: string[], fallback: string): Doc {
  const raw = String(q.sort ?? fallback);
  const desc = raw.startsWith("-");
  const field = desc ? raw.slice(1) : raw;
  return { [allowed.includes(field) ? field : fallback.replace("-", "")]: desc ? -1 : 1 };
}
async function paged(model: any, filter: Doc, q: ListQuery, sort: Doc, populate: string[] = []) {
  const { page, limit, skip } = paging(q);
  let query = model.find(filter).sort(sort).skip(skip).limit(limit);
  for (const path of populate) query = query.populate(path);
  const [items, total] = await Promise.all([query.lean(), model.countDocuments(filter)]);
  return { items: presentMany(items), pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}
function dateRange(q: ListQuery, field: string): Doc {
  const range: Doc = {};
  if (q.from) range.$gte = new Date(String(q.from));
  if (q.to) { const to = new Date(String(q.to)); to.setHours(23, 59, 59, 999); range.$lte = to; }
  return Object.keys(range).length ? { [field]: range } : {};
}

/* ---------------- Vehicles ---------------- */
export async function listVehicles(q: ListQuery) {
  const filter: Doc = {};
  if (q.status) filter.status = q.status;
  if (q.purchaseSource) filter.purchaseSource = q.purchaseSource;
  if (q.make) filter.make = new RegExp(String(q.make), "i");
  if (q.model) filter.model = new RegExp(String(q.model), "i");
  if (q.available === "true") filter.status = { $in: ["IN_STOCK", "RESERVED"] };
  if (q.search) {
    const rx = new RegExp(String(q.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ vin: rx }, { internalId: rx }, { make: rx }, { model: rx }];
  }
  return paged(Vehicle, filter, q, sortSpec(q, ["createdAt", "year", "make", "mileageKm"], "-createdAt"));
}

export async function getVehicle(id: string) {
  const vehicle = await Vehicle.findById(objectId(id, "Vehicle id")).lean();
  if (!vehicle) throw new AppError(404, "VEHICLE_NOT_FOUND", "Vehicle not found.");
  const [purchase, sale, historyItems] = await Promise.all([
    Purchase.findOne({ vehicle: vehicle._id }).lean(),
    Sale.findOne({ vehicle: vehicle._id, status: "ACTIVE" }).lean(),
    VehicleHistory.find({ vehicle: vehicle._id }).sort({ createdAt: -1 }).limit(100).lean(),
  ]);
  return { ...present(vehicle as Doc), purchase: present(purchase as Doc), sale: present(sale as Doc), history: presentMany(historyItems as Doc[]) };
}

export async function getVehicleByVin(vin: string) {
  const normalized = normalizeVin(vin);
  const vehicle = await Vehicle.findOne({ vin: normalized }).lean();
  if (!vehicle) throw new AppError(404, "VEHICLE_NOT_FOUND", `No vehicle registered with VIN ${normalized}.`);
  return getVehicle(String((vehicle as Doc)._id));
}

export async function createVehicle(actor: Actor, input: Doc) {
  const vin = normalizeVin(String(input.vin));
  const session = await mongoose.startSession();
  try {
    let created: Doc | null = null;
    await session.withTransaction(async () => {
      const [vehicle] = await Vehicle.create([{
        ...input, vin, internalId: await nextVehicleInternalId(session),
        status: "PURCHASED", createdBy: actor.id,
      }], { session });
      created = vehicle.toObject();
      await history(vehicle._id, actor, "VEHICLE_REGISTERED", `Vehicle ${vehicle.internalId} registered.`, { toStatus: "PURCHASED" }, session);
      await audit(actor, "VEHICLE_CREATED", { vehicleId: String(vehicle._id), vin }, session);
    });
    return present(created);
  } catch (error) {
    if (isDup(error)) throw duplicateVinError(vin);
    throw error;
  } finally { await session.endSession(); }
}

const TRANSITIONS: Record<string, string[]> = {
  PURCHASED: ["IN_STOCK", "CANCELLED"],
  IN_STOCK: ["RESERVED", "CANCELLED"],
  RESERVED: ["IN_STOCK", "CANCELLED"],
  SOLD: [],
  CANCELLED: [],
};
export async function updateVehicle(actor: Actor, id: string, input: Doc) {
  const session = await mongoose.startSession();
  try {
    let updated: Doc | null = null;
    await session.withTransaction(async () => {
      const vehicle = await Vehicle.findById(objectId(id, "Vehicle id")).session(session);
      if (!vehicle) throw new AppError(404, "VEHICLE_NOT_FOUND", "Vehicle not found.");
      const { status, ...fields } = input;
      Object.assign(vehicle, fields);
      if (status && status !== vehicle.status) {
        if (!TRANSITIONS[String(vehicle.status)]?.includes(status)) {
          throw new AppError(409, "INVALID_STATUS_TRANSITION", `Vehicle cannot move from ${vehicle.status} to ${status}. Sold vehicles return to stock only through sale cancellation.`);
        }
        if (status === "CANCELLED") {
          const activeSale = await Sale.exists({ vehicle: vehicle._id, status: "ACTIVE" }).session(session);
          if (activeSale) throw new AppError(409, "VEHICLE_HAS_ACTIVE_SALE", "Cancel the active sale before cancelling the vehicle.");
        }
        const from = vehicle.status;
        vehicle.status = status;
        await vehicle.save({ session });
        await history(vehicle._id, actor, "STATUS_CHANGED", `Status ${from} → ${status}.`, { fromStatus: from, toStatus: status }, session);
        await audit(actor, "VEHICLE_STATUS_CHANGED", { vehicleId: String(vehicle._id), from, to: status }, session);
      } else {
        await vehicle.save({ session });
      }
      updated = vehicle.toObject();
    });
    return present(updated);
  } finally { await session.endSession(); }
}

/* ---------------- Purchases ---------------- */
export async function createPurchase(actor: Actor, source: PurchaseSource, input: CreatePurchaseInput) {
  if (source === "AUCTION" && !input.auctionHouse) throw new AppError(400, "AUCTION_HOUSE_REQUIRED", "Auction house is required for an auction purchase.");
  if (source === "LOCAL_MARKET" && !input.sellerName) throw new AppError(400, "SELLER_REQUIRED", "Seller name is required for a local purchase.");
  const total = totalAcquisitionCost(input);
  if (input.initialPayment && input.initialPayment.amount > total) {
    throw new AppError(400, "OVERPAYMENT", "Initial payment exceeds the total acquisition cost.");
  }
  const session = await mongoose.startSession();
  try {
    let result: Doc | null = null;
    await session.withTransaction(async () => {
      let vehicle: any;
      if (input.vehicleId) {
        vehicle = await Vehicle.findById(objectId(input.vehicleId, "Vehicle id")).session(session);
        if (!vehicle) throw new AppError(404, "VEHICLE_NOT_FOUND", "Vehicle not found.");
        if (vehicle.purchaseSource !== source) throw new AppError(409, "SOURCE_MISMATCH", "Vehicle purchase source does not match this purchase type.");
        const existing = await Purchase.exists({ vehicle: vehicle._id }).session(session);
        if (existing) throw new AppError(409, "PURCHASE_ALREADY_EXISTS", "This vehicle already has a purchase record.");
      } else {
        const vin = normalizeVin(input.vehicle!.vin);
        const clash = await Vehicle.exists({ vin }).session(session);
        if (clash) throw duplicateVinError(vin);
        [vehicle] = await Vehicle.create([{
          ...input.vehicle, vin, internalId: await nextVehicleInternalId(session),
          status: "IN_STOCK", purchaseSource: source, createdBy: actor.id,
        }], { session });
      }
      const paid = input.initialPayment?.amount ?? 0;
      const [purchase] = await Purchase.create([{
        vehicle: vehicle._id, source, purchaseDate: input.purchaseDate,
        sellerName: input.sellerName, sellerContact: input.sellerContact,
        auctionHouse: input.auctionHouse, auctionLocation: input.auctionLocation,
        auctionLotNumber: input.auctionLotNumber, auctionReference: input.auctionReference,
        auctionType: input.auctionType, auctionSheetGrade: input.auctionSheetGrade,
        basePrice: input.basePrice, buyerFee: input.buyerFee, commission: input.commission,
        relatedCharges: input.relatedCharges, transportationCost: input.transportationCost,
        otherExpenses: input.otherExpenses, purchaseTax: input.purchaseTax,
        totalAcquisitionCost: total, amountPaid: paid, outstandingBalance: total - paid,
        paymentStatus: paymentStatus(total, paid), notes: input.notes, createdBy: actor.id,
      }], { session });
      if (input.initialPayment) {
        await PurchasePayment.create([{ purchase: purchase._id, ...input.initialPayment, status: "POSTED", createdBy: actor.id }], { session });
      }
      if (vehicle.status === "PURCHASED") {
        vehicle.status = "IN_STOCK";
        await vehicle.save({ session });
      }
      await history(vehicle._id, actor, "PURCHASED", `Purchased via ${source === "AUCTION" ? "auction" : "local market"} for total acquisition cost ¥${total.toLocaleString("en-US")}.`, { toStatus: "IN_STOCK", metadata: { purchaseId: String(purchase._id), source } }, session);
      await audit(actor, "PURCHASE_CREATED", { purchaseId: String(purchase._id), vehicleId: String(vehicle._id), source, totalAcquisitionCost: total }, session);
      result = { ...purchase.toObject(), vehicle: vehicle.toObject() };
    });
    return present(result);
  } catch (error) {
    if (isDup(error)) throw new AppError(409, "DUPLICATE_RECORD", "A vehicle or purchase with the same unique value already exists (duplicate VIN or duplicate purchase).");
    throw error;
  } finally { await session.endSession(); }
}

export async function listPurchases(source: PurchaseSource, q: ListQuery) {
  const filter: Doc = { source, ...dateRange(q, "purchaseDate") };
  if (q.paymentStatus) filter.paymentStatus = q.paymentStatus;
  if (q.auctionHouse) filter.auctionHouse = new RegExp(String(q.auctionHouse), "i");
  const result = await paged(Purchase, filter, q, sortSpec(q, ["purchaseDate", "totalAcquisitionCost", "createdAt"], "-purchaseDate"), ["vehicle"]);
  if (q.search) {
    const term = String(q.search).toLowerCase();
    result.items = result.items.filter((item: Doc) =>
      [item.vehicle?.vin, item.vehicle?.internalId, item.vehicle?.make, item.vehicle?.model, item.sellerName, item.auctionHouse]
        .some((v) => String(v ?? "").toLowerCase().includes(term)));
  }
  return result;
}

export async function getPurchase(source: PurchaseSource, id: string) {
  const purchase = await Purchase.findOne({ _id: objectId(id, "Purchase id"), source }).populate("vehicle").lean();
  if (!purchase) throw new AppError(404, "PURCHASE_NOT_FOUND", "Purchase not found.");
  const payments = await PurchasePayment.find({ purchase: (purchase as Doc)._id }).sort({ paymentDate: 1, createdAt: 1 }).lean();
  return { ...present(purchase as Doc), payments: presentMany(payments as Doc[]) };
}

export async function updatePurchase(actor: Actor, source: PurchaseSource, id: string, input: Doc) {
  const session = await mongoose.startSession();
  try {
    let updated: Doc | null = null;
    await session.withTransaction(async () => {
      const purchase: any = await Purchase.findOne({ _id: objectId(id, "Purchase id"), source }).session(session);
      if (!purchase) throw new AppError(404, "PURCHASE_NOT_FOUND", "Purchase not found.");
      const vehicle: any = await Vehicle.findById(purchase.vehicle).session(session);
      if (vehicle?.status === "SOLD") throw new AppError(409, "VEHICLE_SOLD", "Purchase costs cannot change after the vehicle is sold; historical costs are preserved.");
      Object.assign(purchase, input);
      purchase.totalAcquisitionCost = totalAcquisitionCost(purchase);
      if (purchase.totalAcquisitionCost < purchase.amountPaid) {
        throw new AppError(400, "TOTAL_BELOW_PAID", "Total acquisition cost cannot be lower than the amount already paid. Reverse a payment first.");
      }
      purchase.outstandingBalance = purchase.totalAcquisitionCost - purchase.amountPaid;
      purchase.paymentStatus = paymentStatus(purchase.totalAcquisitionCost, purchase.amountPaid);
      await purchase.save({ session });
      await audit(actor, "PURCHASE_UPDATED", { purchaseId: String(purchase._id), totalAcquisitionCost: purchase.totalAcquisitionCost }, session);
      updated = purchase.toObject();
    });
    return present(updated);
  } finally { await session.endSession(); }
}

/* ---------------- Sales ---------------- */
export async function createSale(actor: Actor, channel: SaleChannel, input: CreateSaleInput) {
  if (channel === "AUCTION" && !input.auctionHouse) throw new AppError(400, "AUCTION_HOUSE_REQUIRED", "Auction house is required for an auction sale.");
  if (channel === "LOCAL_MARKET" && !input.buyerName) throw new AppError(400, "BUYER_REQUIRED", "Buyer name is required for a local sale.");
  if (input.idempotencyKey) {
    const existing = await Sale.findOne({ idempotencyKey: input.idempotencyKey }).populate("vehicle").lean();
    if (existing) return { sale: present(existing as Doc), duplicate: true };
  }
  const session = await mongoose.startSession();
  try {
    let result: Doc | null = null;
    await session.withTransaction(async () => {
      const vehicle: any = await Vehicle.findById(objectId(input.vehicleId, "Vehicle id")).session(session);
      if (!vehicle) throw new AppError(404, "VEHICLE_NOT_FOUND", "Vehicle not found.");
      if (!["IN_STOCK", "RESERVED"].includes(vehicle.status)) {
        throw new AppError(409, "VEHICLE_NOT_AVAILABLE", `Vehicle is ${vehicle.status} and cannot be sold. Only available stock can be sold.`);
      }
      const purchase: any = await Purchase.findOne({ vehicle: vehicle._id }).session(session);
      if (!purchase) throw new AppError(409, "NO_PURCHASE_RECORD", "Vehicle has no purchase record, so profit cannot be calculated.");
      if (input.saleDate < purchase.purchaseDate) throw new AppError(400, "INVALID_SALE_DATE", "Sale date cannot be before the purchase date.");
      const figures = saleFigures(input, purchase.totalAcquisitionCost);
      const received = input.initialPayment?.amount ?? 0;
      const receivableTotal = Math.max(0, figures.netProceeds);
      if (received > receivableTotal) throw new AppError(400, "OVERPAYMENT", "Initial payment exceeds net sale proceeds.");
      const [sale] = await Sale.create([{
        vehicle: vehicle._id, purchase: purchase._id, channel, saleDate: input.saleDate,
        buyerName: input.buyerName, buyerContact: input.buyerContact,
        auctionHouse: input.auctionHouse, auctionLocation: input.auctionLocation,
        auctionLotNumber: input.auctionLotNumber, auctionReference: input.auctionReference,
        grossPrice: input.grossPrice, sellerCommission: input.sellerCommission,
        sellingFees: input.sellingFees, otherExpenses: input.otherExpenses,
        ...figures, amountReceived: received,
        outstandingBalance: receivableTotal - received,
        paymentStatus: paymentStatus(receivableTotal, received),
        status: "ACTIVE", idempotencyKey: input.idempotencyKey ?? null,
        notes: input.notes, createdBy: actor.id,
      }], { session });
      if (input.initialPayment) {
        await SalePayment.create([{ sale: sale._id, ...input.initialPayment, status: "POSTED", createdBy: actor.id }], { session });
      }
      const from = vehicle.status;
      vehicle.status = "SOLD";
      await vehicle.save({ session });
      await history(vehicle._id, actor, "SOLD", `Sold via ${channel === "AUCTION" ? "auction" : "local market"}. Net proceeds ¥${figures.netProceeds.toLocaleString("en-US")}, profit/loss ¥${figures.profitLoss.toLocaleString("en-US")}.`, { fromStatus: from, toStatus: "SOLD", metadata: { saleId: String(sale._id), channel } }, session);
      await audit(actor, "SALE_CREATED", { saleId: String(sale._id), vehicleId: String(vehicle._id), channel, profitLoss: figures.profitLoss }, session);
      result = { ...sale.toObject(), vehicle: vehicle.toObject(), purchase: purchase.toObject() };
    });
    return { sale: present(result), duplicate: false };
  } catch (error) {
    if (isDup(error)) {
      if (input.idempotencyKey) {
        const existing = await Sale.findOne({ idempotencyKey: input.idempotencyKey }).populate("vehicle").lean();
        if (existing) return { sale: present(existing as Doc), duplicate: true };
      }
      throw new AppError(409, "DUPLICATE_SALE", "This vehicle already has an active sale.");
    }
    throw error;
  } finally { await session.endSession(); }
}

export async function listSales(channel: SaleChannel, q: ListQuery) {
  const filter: Doc = { channel, status: q.status ?? "ACTIVE", ...dateRange(q, "saleDate") };
  if (q.paymentStatus) filter.paymentStatus = q.paymentStatus;
  if (q.profitStatus) filter.profitStatus = q.profitStatus;
  if (q.auctionHouse) filter.auctionHouse = new RegExp(String(q.auctionHouse), "i");
  const result = await paged(Sale, filter, q, sortSpec(q, ["saleDate", "grossPrice", "profitLoss", "createdAt"], "-saleDate"), ["vehicle", "purchase"]);
  if (q.search) {
    const term = String(q.search).toLowerCase();
    result.items = result.items.filter((item: Doc) =>
      [item.vehicle?.vin, item.vehicle?.internalId, item.vehicle?.make, item.vehicle?.model, item.buyerName, item.auctionHouse]
        .some((v) => String(v ?? "").toLowerCase().includes(term)));
  }
  return result;
}

export async function getSale(channel: SaleChannel, id: string) {
  const sale = await Sale.findOne({ _id: objectId(id, "Sale id"), channel }).populate("vehicle").populate("purchase").lean();
  if (!sale) throw new AppError(404, "SALE_NOT_FOUND", "Sale not found.");
  const payments = await SalePayment.find({ sale: (sale as Doc)._id }).sort({ paymentDate: 1, createdAt: 1 }).lean();
  return { ...present(sale as Doc), payments: presentMany(payments as Doc[]) };
}

export async function cancelSale(actor: Actor, channel: SaleChannel, id: string, reason: string) {
  const session = await mongoose.startSession();
  try {
    let updated: Doc | null = null;
    await session.withTransaction(async () => {
      const sale: any = await Sale.findOne({ _id: objectId(id, "Sale id"), channel }).session(session);
      if (!sale) throw new AppError(404, "SALE_NOT_FOUND", "Sale not found.");
      if (sale.status !== "ACTIVE") throw new AppError(409, "SALE_ALREADY_CANCELLED", "This sale is already cancelled.");
      if (sale.amountReceived > 0) throw new AppError(409, "PAYMENTS_EXIST", "Reverse all received payments before cancelling this sale.");
      sale.status = "CANCELLED";
      sale.cancelledBy = actor.id;
      sale.cancelledAt = new Date();
      sale.cancellationReason = reason;
      await sale.save({ session });
      const vehicle: any = await Vehicle.findById(sale.vehicle).session(session);
      if (vehicle && vehicle.status === "SOLD") {
        vehicle.status = "IN_STOCK";
        await vehicle.save({ session });
      }
      await history(sale.vehicle, actor, "SALE_CANCELLED", `Sale cancelled: ${reason}. Vehicle returned to stock.`, { fromStatus: "SOLD", toStatus: "IN_STOCK", metadata: { saleId: String(sale._id) } }, session);
      await audit(actor, "SALE_CANCELLED", { saleId: String(sale._id), reason }, session);
      updated = sale.toObject();
    });
    return present(updated);
  } finally { await session.endSession(); }
}

/* ---------------- Payments ---------------- */
async function recomputePurchase(purchase: any, session: mongoose.ClientSession) {
  const [agg] = await PurchasePayment.aggregate([
    { $match: { purchase: purchase._id, status: "POSTED" } },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]).session(session);
  purchase.amountPaid = agg?.total ?? 0;
  purchase.outstandingBalance = purchase.totalAcquisitionCost - purchase.amountPaid;
  purchase.paymentStatus = paymentStatus(purchase.totalAcquisitionCost, purchase.amountPaid);
  await purchase.save({ session });
}
async function recomputeSale(sale: any, session: mongoose.ClientSession) {
  const [agg] = await SalePayment.aggregate([
    { $match: { sale: sale._id, status: "POSTED" } },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]).session(session);
  const receivableTotal = Math.max(0, sale.netProceeds);
  sale.amountReceived = agg?.total ?? 0;
  sale.outstandingBalance = receivableTotal - sale.amountReceived;
  sale.paymentStatus = paymentStatus(receivableTotal, sale.amountReceived);
  await sale.save({ session });
}

export async function createPurchasePayment(actor: Actor, input: CreatePaymentInput) {
  if (!input.purchaseId) throw new AppError(400, "PURCHASE_REQUIRED", "purchaseId is required.");
  if (input.idempotencyKey) {
    const existing = await PurchasePayment.findOne({ idempotencyKey: input.idempotencyKey }).lean();
    if (existing) return { payment: present(existing as Doc), duplicate: true };
  }
  const session = await mongoose.startSession();
  try {
    let result: Doc | null = null;
    await session.withTransaction(async () => {
      const purchase: any = await Purchase.findById(objectId(input.purchaseId!, "Purchase id")).session(session);
      if (!purchase) throw new AppError(404, "PURCHASE_NOT_FOUND", "Purchase not found.");
      if (input.amount > purchase.outstandingBalance) {
        throw new AppError(400, "OVERPAYMENT", `Payment exceeds outstanding balance of ¥${purchase.outstandingBalance.toLocaleString("en-US")}.`);
      }
      const [payment] = await PurchasePayment.create([{
        purchase: purchase._id, amount: input.amount, paymentDate: input.paymentDate,
        method: input.method, reference: input.reference, notes: input.notes,
        status: "POSTED", idempotencyKey: input.idempotencyKey ?? null, createdBy: actor.id,
      }], { session });
      await recomputePurchase(purchase, session);
      await history(purchase.vehicle, actor, "PURCHASE_PAYMENT", `Purchase payment ¥${input.amount.toLocaleString("en-US")} (${input.method}). Outstanding ¥${purchase.outstandingBalance.toLocaleString("en-US")}.`, { metadata: { paymentId: String(payment._id) } }, session);
      await audit(actor, "PURCHASE_PAYMENT_CREATED", { paymentId: String(payment._id), purchaseId: String(purchase._id), amount: input.amount }, session);
      result = { ...payment.toObject(), purchase: purchase.toObject() };
    });
    return { payment: present(result), duplicate: false };
  } catch (error) {
    if (isDup(error) && input.idempotencyKey) {
      const existing = await PurchasePayment.findOne({ idempotencyKey: input.idempotencyKey }).lean();
      if (existing) return { payment: present(existing as Doc), duplicate: true };
    }
    throw error;
  } finally { await session.endSession(); }
}

export async function createSalePayment(actor: Actor, input: CreatePaymentInput) {
  if (!input.saleId) throw new AppError(400, "SALE_REQUIRED", "saleId is required.");
  if (input.idempotencyKey) {
    const existing = await SalePayment.findOne({ idempotencyKey: input.idempotencyKey }).lean();
    if (existing) return { payment: present(existing as Doc), duplicate: true };
  }
  const session = await mongoose.startSession();
  try {
    let result: Doc | null = null;
    await session.withTransaction(async () => {
      const sale: any = await Sale.findById(objectId(input.saleId!, "Sale id")).session(session);
      if (!sale) throw new AppError(404, "SALE_NOT_FOUND", "Sale not found.");
      if (sale.status !== "ACTIVE") throw new AppError(409, "SALE_CANCELLED", "Payments cannot be added to a cancelled sale.");
      if (input.amount > sale.outstandingBalance) {
        throw new AppError(400, "OVERPAYMENT", `Payment exceeds outstanding receivable of ¥${sale.outstandingBalance.toLocaleString("en-US")}.`);
      }
      const [payment] = await SalePayment.create([{
        sale: sale._id, amount: input.amount, paymentDate: input.paymentDate,
        method: input.method, reference: input.reference, notes: input.notes,
        status: "POSTED", idempotencyKey: input.idempotencyKey ?? null, createdBy: actor.id,
      }], { session });
      await recomputeSale(sale, session);
      await history(sale.vehicle, actor, "SALE_PAYMENT", `Sale payment received ¥${input.amount.toLocaleString("en-US")} (${input.method}). Outstanding ¥${sale.outstandingBalance.toLocaleString("en-US")}.`, { metadata: { paymentId: String(payment._id) } }, session);
      await audit(actor, "SALE_PAYMENT_CREATED", { paymentId: String(payment._id), saleId: String(sale._id), amount: input.amount }, session);
      result = { ...payment.toObject(), sale: sale.toObject() };
    });
    return { payment: present(result), duplicate: false };
  } catch (error) {
    if (isDup(error) && input.idempotencyKey) {
      const existing = await SalePayment.findOne({ idempotencyKey: input.idempotencyKey }).lean();
      if (existing) return { payment: present(existing as Doc), duplicate: true };
    }
    throw error;
  } finally { await session.endSession(); }
}

export async function listPurchasePayments(q: ListQuery) {
  const filter: Doc = {};
  if (q.purchaseId) filter.purchase = objectId(String(q.purchaseId), "Purchase id");
  if (q.status) filter.status = q.status;
  return paged(PurchasePayment, filter, q, sortSpec(q, ["paymentDate", "createdAt", "amount"], "-paymentDate"));
}
export async function listSalePayments(q: ListQuery) {
  const filter: Doc = {};
  if (q.saleId) filter.sale = objectId(String(q.saleId), "Sale id");
  if (q.status) filter.status = q.status;
  return paged(SalePayment, filter, q, sortSpec(q, ["paymentDate", "createdAt", "amount"], "-paymentDate"));
}

export async function reversePayment(actor: Actor, kind: "purchase" | "sale", id: string, reason: string) {
  const session = await mongoose.startSession();
  try {
    let updated: Doc | null = null;
    await session.withTransaction(async () => {
      const Model = kind === "purchase" ? PurchasePayment : SalePayment;
      const payment: any = await Model.findById(objectId(id, "Payment id")).session(session);
      if (!payment) throw new AppError(404, "PAYMENT_NOT_FOUND", "Payment not found.");
      if (payment.status === "REVERSED") throw new AppError(409, "PAYMENT_ALREADY_REVERSED", "This payment is already reversed.");
      payment.status = "REVERSED";
      payment.reversedBy = actor.id;
      payment.reversedAt = new Date();
      payment.reversalReason = reason;
      await payment.save({ session });
      let vehicleId: unknown;
      if (kind === "purchase") {
        const purchase: any = await Purchase.findById(payment.purchase).session(session);
        await recomputePurchase(purchase, session);
        vehicleId = purchase.vehicle;
      } else {
        const sale: any = await Sale.findById(payment.sale).session(session);
        await recomputeSale(sale, session);
        vehicleId = sale.vehicle;
      }
      await history(vehicleId, actor, "PAYMENT_REVERSED", `${kind} payment ¥${payment.amount.toLocaleString("en-US")} reversed: ${reason}.`, { metadata: { paymentId: String(payment._id), kind } }, session);
      await audit(actor, "PAYMENT_REVERSED", { paymentId: String(payment._id), kind, amount: payment.amount, reason }, session);
      updated = payment.toObject();
    });
    return present(updated);
  } finally { await session.endSession(); }
}

/* ---------------- Reports (aggregation only) ---------------- */
function reportSaleMatch(q: ListQuery): Doc {
  const match: Doc = { status: "ACTIVE", ...dateRange(q, "saleDate") };
  if (q.channel) match.channel = q.channel;
  if (q.profitStatus) match.profitStatus = q.profitStatus;
  if (q.paymentStatus) match.paymentStatus = q.paymentStatus;
  if (q.auctionHouse) match.auctionHouse = new RegExp(String(q.auctionHouse), "i");
  return match;
}

export async function profitLossReport(q: ListQuery) {
  const { page, limit, skip } = paging(q);
  const pipeline: Doc[] = [
    { $match: reportSaleMatch(q) },
    { $lookup: { from: "vehicles", localField: "vehicle", foreignField: "_id", as: "vehicleDoc" } },
    { $unwind: "$vehicleDoc" },
    { $lookup: { from: "purchases", localField: "purchase", foreignField: "_id", as: "purchaseDoc" } },
    { $unwind: "$purchaseDoc" },
  ];
  const extra: Doc = {};
  if (q.source) extra["purchaseDoc.source"] = q.source;
  if (q.make) extra["vehicleDoc.make"] = new RegExp(String(q.make), "i");
  if (q.model) extra["vehicleDoc.model"] = new RegExp(String(q.model), "i");
  if (q.search) {
    const rx = new RegExp(String(q.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    extra.$or = [{ "vehicleDoc.vin": rx }, { "vehicleDoc.internalId": rx }, { "vehicleDoc.make": rx }, { "vehicleDoc.model": rx }];
  }
  if (Object.keys(extra).length) pipeline.push({ $match: extra });
  pipeline.push({
    $facet: {
      items: [
        { $sort: sortSpec(q, ["saleDate", "profitLoss", "grossPrice"], "-saleDate") },
        { $skip: skip }, { $limit: limit },
        { $project: {
          _id: 0, saleId: { $toString: "$_id" },
          vehicleId: "$vehicleDoc.internalId", vin: "$vehicleDoc.vin",
          make: "$vehicleDoc.make", model: "$vehicleDoc.model", year: "$vehicleDoc.year",
          purchaseSource: "$purchaseDoc.source", purchaseDate: "$purchaseDoc.purchaseDate",
          purchasePrice: "$purchaseDoc.basePrice", totalAcquisitionCost: "$purchaseDoc.totalAcquisitionCost",
          purchasePaymentStatus: "$purchaseDoc.paymentStatus",
          sellingChannel: "$channel", saleDate: 1, grossPrice: 1, totalSellingExpenses: 1,
          netProceeds: 1, profitLoss: 1, profitMarginPercent: 1, profitStatus: 1,
          amountReceived: 1, outstandingReceivable: "$outstandingBalance",
          salePaymentStatus: "$paymentStatus",
        } },
      ],
      totals: [{ $group: {
        _id: null, vehiclesSold: { $sum: 1 }, grossRevenue: { $sum: "$grossPrice" },
        netProceeds: { $sum: "$netProceeds" }, realizedProfitLoss: { $sum: "$profitLoss" },
        totalProfit: { $sum: { $cond: [{ $gt: ["$profitLoss", 0] }, "$profitLoss", 0] } },
        totalLoss: { $sum: { $cond: [{ $lt: ["$profitLoss", 0] }, "$profitLoss", 0] } },
        cashReceived: { $sum: "$amountReceived" }, outstandingReceivables: { $sum: "$outstandingBalance" },
      } }],
      count: [{ $count: "total" }],
    },
  });
  const [result] = await Sale.aggregate(pipeline as any);
  const total = result?.count?.[0]?.total ?? 0;
  return {
    items: result?.items ?? [],
    totals: result?.totals?.[0] ?? { vehiclesSold: 0, grossRevenue: 0, netProceeds: 0, realizedProfitLoss: 0, totalProfit: 0, totalLoss: 0, cashReceived: 0, outstandingReceivables: 0 },
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    formula: "Profit/Loss = (Gross Selling Price − Selling Expenses) − Total Acquisition Cost. Margin = Profit ÷ Net Proceeds × 100. Cash received and outstanding receivables are tracked separately from realized profit.",
  };
}

export async function tradingSummary(q: ListQuery) {
  const purchaseMatch: Doc = { ...dateRange(q, "purchaseDate") };
  if (q.source) purchaseMatch.source = q.source;
  const [purchaseAgg, saleAgg, stockAgg, vehicleAgg, best, worst, recentPurchases, recentSales, stock, sourceChannel] = await Promise.all([
    Purchase.aggregate([
      { $match: purchaseMatch },
      { $group: { _id: "$source", count: { $sum: 1 }, acquisitionCost: { $sum: "$totalAcquisitionCost" }, paid: { $sum: "$amountPaid" }, payable: { $sum: "$outstandingBalance" } } },
    ]),
    Sale.aggregate([
      { $match: reportSaleMatch(q) },
      { $group: { _id: "$channel", count: { $sum: 1 }, grossRevenue: { $sum: "$grossPrice" }, netProceeds: { $sum: "$netProceeds" },
        profit: { $sum: { $cond: [{ $gt: ["$profitLoss", 0] }, "$profitLoss", 0] } },
        loss: { $sum: { $cond: [{ $lt: ["$profitLoss", 0] }, "$profitLoss", 0] } },
        realized: { $sum: "$profitLoss" }, received: { $sum: "$amountReceived" }, receivable: { $sum: "$outstandingBalance" } } },
    ]),
    Purchase.aggregate([
      { $lookup: { from: "vehicles", localField: "vehicle", foreignField: "_id", as: "v" } },
      { $unwind: "$v" },
      { $match: { "v.status": { $in: ["IN_STOCK", "RESERVED", "PURCHASED"] } } },
      { $group: { _id: null, count: { $sum: 1 }, stockValue: { $sum: "$totalAcquisitionCost" } } },
    ]),
    Vehicle.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    Sale.find({ status: "ACTIVE", profitLoss: { $gt: 0 } }).sort({ profitLoss: -1 }).limit(5).populate("vehicle").lean(),
    Sale.find({ status: "ACTIVE", profitLoss: { $lt: 0 } }).sort({ profitLoss: 1 }).limit(5).populate("vehicle").lean(),
    Purchase.find(purchaseMatch).sort({ purchaseDate: -1 }).limit(5).populate("vehicle").lean(),
    Sale.find(reportSaleMatch(q)).sort({ saleDate: -1 }).limit(5).populate("vehicle").lean(),
    Vehicle.find({ status: { $in: ["IN_STOCK", "RESERVED"] } }).sort({ createdAt: -1 }).limit(10).lean(),
    Sale.aggregate([
      { $match: reportSaleMatch(q) },
      { $lookup: { from: "purchases", localField: "purchase", foreignField: "_id", as: "p" } },
      { $unwind: "$p" },
      { $group: { _id: { source: "$p.source", channel: "$channel" }, count: { $sum: 1 }, profitLoss: { $sum: "$profitLoss" } } },
    ]),
  ]);
  const sum = (rows: Doc[], field: string) => rows.reduce((acc, r) => acc + (r[field] ?? 0), 0);
  const byKey = (rows: Doc[], key: string) => rows.find((r) => r._id === key) ?? { count: 0 };
  return {
    cards: {
      totalPurchased: sum(purchaseAgg, "count"),
      auctionPurchases: byKey(purchaseAgg, "AUCTION").count,
      localPurchases: byKey(purchaseAgg, "LOCAL_MARKET").count,
      totalSold: sum(saleAgg, "count"),
      auctionSales: byKey(saleAgg, "AUCTION").count,
      localSales: byKey(saleAgg, "LOCAL_MARKET").count,
      vehiclesInStock: stockAgg[0]?.count ?? 0,
      stockAcquisitionValue: stockAgg[0]?.stockValue ?? 0,
      totalSalesRevenue: sum(saleAgg, "grossRevenue"),
      netProceeds: sum(saleAgg, "netProceeds"),
      realizedProfit: sum(saleAgg, "profit"),
      realizedLoss: sum(saleAgg, "loss"),
      realizedProfitLoss: sum(saleAgg, "realized"),
      cashReceived: sum(saleAgg, "received"),
      outstandingReceivables: sum(saleAgg, "receivable"),
      outstandingPayables: sum(purchaseAgg, "payable"),
      purchaseAmountPaid: sum(purchaseAgg, "paid"),
    },
    vehicleStatusCounts: Object.fromEntries(vehicleAgg.map((r: Doc) => [r._id, r.count])),
    sourceVsChannel: sourceChannel.map((r: Doc) => ({ purchaseSource: r._id.source, sellingChannel: r._id.channel, count: r.count, profitLoss: r.profitLoss })),
    bestPerforming: presentMany(best as Doc[]),
    soldAtLoss: presentMany(worst as Doc[]),
    recentPurchases: presentMany(recentPurchases as Doc[]),
    recentSales: presentMany(recentSales as Doc[]),
    vehiclesInStock: presentMany(stock as Doc[]),
  };
}

export async function monthlyTrading(q: ListQuery) {
  const months = Math.min(36, Math.max(1, Number(q.months ?? 12) || 12));
  const since = new Date();
  since.setMonth(since.getMonth() - (months - 1), 1);
  since.setHours(0, 0, 0, 0);
  const [purchases, sales] = await Promise.all([
    Purchase.aggregate([
      { $match: { purchaseDate: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$purchaseDate" } }, count: { $sum: 1 }, acquisitionCost: { $sum: "$totalAcquisitionCost" } } },
    ]),
    Sale.aggregate([
      { $match: { status: "ACTIVE", saleDate: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$saleDate" } }, count: { $sum: 1 }, grossRevenue: { $sum: "$grossPrice" }, profitLoss: { $sum: "$profitLoss" } } },
    ]),
  ]);
  const map = new Map<string, Doc>();
  for (let i = 0; i < months; i += 1) {
    const d = new Date(since); d.setMonth(since.getMonth() + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    map.set(key, { month: key, purchases: 0, purchaseCost: 0, sales: 0, salesRevenue: 0, profitLoss: 0 });
  }
  for (const row of purchases) { const entry = map.get(row._id); if (entry) { entry.purchases = row.count; entry.purchaseCost = row.acquisitionCost; } }
  for (const row of sales) { const entry = map.get(row._id); if (entry) { entry.sales = row.count; entry.salesRevenue = row.grossRevenue; entry.profitLoss = row.profitLoss; } }
  return { months: [...map.values()] };
}
