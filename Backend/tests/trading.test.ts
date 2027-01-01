import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { provisionInitialAdmins } from "../scripts/create-admins.js";
import { app } from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/database/connection.js";
import { Admin } from "../src/models/Admin.js";
import { AuditLog } from "../src/models/AuditLog.js";
import { Session } from "../src/models/Session.js";
import {
  Counter, Purchase, PurchasePayment, Sale, SalePayment, Vehicle, VehicleHistory,
} from "../src/models/trading.js";

const ADMIN_ONE = { adminName: "QSM Admin One", password: "Str0ng!PasswordOne" };
const ADMIN_TWO = { adminName: "QSM Admin Two", password: "Str0ng!PasswordTwo" };

let replSet: MongoMemoryReplSet;
let dbPath: string;
type Agent = ReturnType<typeof request.agent>;
let agent: Agent;
let csrf = "";

async function refreshCsrf(): Promise<string> {
  const response = await agent.get("/api/v1/auth/csrf").expect(200);
  csrf = response.body.data.csrfToken as string;
  return csrf;
}
const post = (url: string) => agent.post(url).set("x-csrf-token", csrf);

let vinCounter = 0;
function vehicleBody(overrides: Record<string, unknown> = {}) {
  vinCounter += 1;
  return {
    vin: `JTDBR32E8${String(1000000 + vinCounter)}`,
    make: "Toyota", model: "Corolla", year: 2019, grade: "4",
    engineCc: 1500, fuelType: "Petrol", transmission: "Automatic",
    mileageKm: 82000, exteriorColor: "White", steeringSide: "RIGHT",
    currentLocation: "QSM_YARD", locationDescription: "", notes: "",
    ...overrides,
  };
}
function auctionPurchaseBody(overrides: Record<string, unknown> = {}) {
  return {
    vehicle: vehicleBody(),
    purchaseDate: "2026-01-10",
    auctionHouse: "USS Tokyo", auctionLocation: "Tokyo", auctionLotNumber: "12345",
    auctionReference: "USS-2026-001", auctionType: "Regular", auctionSheetGrade: "4",
    // Total = 1,000,000 + 15,000 + 10,000 + 5,000 + 30,000 + 0 + 0 = 1,060,000
    basePrice: 1_000_000, buyerFee: 15_000, commission: 10_000, relatedCharges: 5_000,
    transportationCost: 30_000, otherExpenses: 0, purchaseTax: 0,
    ...overrides,
  };
}
function localPurchaseBody(overrides: Record<string, unknown> = {}) {
  return {
    vehicle: vehicleBody(),
    purchaseDate: "2026-01-12",
    sellerName: "Tokyo Motors KK", sellerContact: "dealer@example.jp",
    // Total = 800,000 + 20,000 transport + 10,000 other = 830,000
    basePrice: 800_000, buyerFee: 0, commission: 0, relatedCharges: 0,
    transportationCost: 20_000, otherExpenses: 10_000, purchaseTax: 0,
    ...overrides,
  };
}

beforeAll(async () => {
  dbPath = mkdtempSync(join(process.cwd(), "node_modules", ".tmp-mongo-repl-"));
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
    instanceOpts: [{ dbPath }],
  });
  await connectDatabase(replSet.getUri());
  await Promise.all([
    Admin.createIndexes(), Session.createIndexes(), AuditLog.createIndexes(),
    Vehicle.createIndexes(), Purchase.createIndexes(), Sale.createIndexes(),
    PurchasePayment.createIndexes(), SalePayment.createIndexes(),
    VehicleHistory.createIndexes(), Counter.createIndexes(),
  ]);
});

afterAll(async () => {
  await disconnectDatabase();
  await replSet.stop();
  rmSync(dbPath, { recursive: true, force: true });
});

beforeEach(async () => {
  await Promise.all([
    Admin.deleteMany({}), Session.deleteMany({}), AuditLog.deleteMany({}),
    Vehicle.deleteMany({}), Purchase.deleteMany({}), Sale.deleteMany({}),
    PurchasePayment.deleteMany({}), SalePayment.deleteMany({}),
    VehicleHistory.deleteMany({}), Counter.deleteMany({}),
  ]);
  await provisionInitialAdmins([ADMIN_ONE, ADMIN_TWO]);
  agent = request.agent(app);
  await refreshCsrf();
  await post("/api/v1/auth/login").send(ADMIN_ONE).expect(200);
  await refreshCsrf();
});

describe("authentication guard", () => {
  it("rejects unauthenticated trading access", async () => {
    await request(app).get("/api/v1/vehicles").expect(401);
    await request(app).get("/api/v1/reports/trading-summary").expect(401);
    await request(app).post("/api/v1/auction-purchases").send({}).expect(401);
  });
});

describe("purchases and VIN protection", () => {
  it("creates an auction purchase with itemized total and internal ID", async () => {
    const response = await post("/api/v1/auction-purchases").send(auctionPurchaseBody()).expect(201);
    expect(response.body.data.totalAcquisitionCost).toBe(1_060_000);
    expect(response.body.data.outstandingBalance).toBe(1_060_000);
    expect(response.body.data.paymentStatus).toBe("UNPAID");
    expect(response.body.data.vehicle.internalId).toBe("QSM-000001");
    expect(response.body.data.vehicle.status).toBe("IN_STOCK");
    expect(response.body.data.vehicle.purchaseSource).toBe("AUCTION");
  });

  it("creates a local purchase with a simpler form", async () => {
    const response = await post("/api/v1/local-purchases").send(localPurchaseBody()).expect(201);
    expect(response.body.data.totalAcquisitionCost).toBe(830_000);
    expect(response.body.data.source).toBe("LOCAL_MARKET");
    expect(response.body.data.sellerName).toBe("Tokyo Motors KK");
  });

  it("rejects duplicate VIN including normalization variants", async () => {
    const body = auctionPurchaseBody();
    await post("/api/v1/auction-purchases").send(body).expect(201);
    const vin = (body.vehicle as { vin: string }).vin;
    const duplicate = await post("/api/v1/local-purchases")
      .send(localPurchaseBody({ vehicle: vehicleBody({ vin: ` ${vin.toLowerCase()} ` }) }))
      .expect(409);
    expect(duplicate.body.code).toBe("DUPLICATE_VIN");
    expect(await Vehicle.countDocuments()).toBe(1);
  });

  it("rejects concurrent duplicate VIN registrations", async () => {
    const vin = "CONCURRENTVIN001";
    const results = await Promise.allSettled([
      post("/api/v1/auction-purchases").send(auctionPurchaseBody({ vehicle: vehicleBody({ vin }) })),
      post("/api/v1/local-purchases").send(localPurchaseBody({ vehicle: vehicleBody({ vin }) })),
    ]);
    const statuses = results.map((r) => (r.status === "fulfilled" ? r.value.status : 0)).sort();
    expect(statuses).toEqual([201, 409]);
    expect(await Vehicle.countDocuments({ vin })).toBe(1);
  });

  it("validates money as nonnegative whole JPY", async () => {
    await post("/api/v1/auction-purchases").send(auctionPurchaseBody({ basePrice: -1 })).expect(400);
    await post("/api/v1/auction-purchases").send(auctionPurchaseBody({ basePrice: 100.5 })).expect(400);
  });

  it("finds a vehicle by VIN and records history", async () => {
    const created = await post("/api/v1/auction-purchases").send(auctionPurchaseBody()).expect(201);
    const vin = created.body.data.vehicle.vin as string;
    const found = await agent.get(`/api/v1/vehicles/vin/${vin.toLowerCase()}`).expect(200);
    expect(found.body.data.internalId).toBe("QSM-000001");
    expect(found.body.data.purchase.totalAcquisitionCost).toBe(1_060_000);
    expect(found.body.data.history.length).toBeGreaterThan(0);
  });
});

describe("purchase payments", () => {
  it("tracks partial then full payment and rejects overpayment", async () => {
    const purchase = (await post("/api/v1/auction-purchases").send(auctionPurchaseBody()).expect(201)).body.data;
    const first = await post("/api/v1/purchase-payments").send({
      purchaseId: purchase.id, amount: 500_000, paymentDate: "2026-01-11",
      method: "BANK_TRANSFER", reference: "TXN-1", idempotencyKey: "pay-key-0001",
    }).expect(201);
    expect(first.body.data.purchase.amountPaid).toBe(500_000);
    expect(first.body.data.purchase.outstandingBalance).toBe(560_000);
    expect(first.body.data.purchase.paymentStatus).toBe("PARTIALLY_PAID");

    // Duplicate submission with same idempotency key returns original, no double count.
    const duplicate = await post("/api/v1/purchase-payments").send({
      purchaseId: purchase.id, amount: 500_000, paymentDate: "2026-01-11",
      method: "BANK_TRANSFER", reference: "TXN-1", idempotencyKey: "pay-key-0001",
    }).expect(200);
    expect(duplicate.body.data.id).toBe(first.body.data.id);

    await post("/api/v1/purchase-payments").send({
      purchaseId: purchase.id, amount: 560_001, paymentDate: "2026-01-12", method: "CASH",
    }).expect(400);

    const second = await post("/api/v1/purchase-payments").send({
      purchaseId: purchase.id, amount: 560_000, paymentDate: "2026-01-12", method: "CASH",
    }).expect(201);
    expect(second.body.data.purchase.paymentStatus).toBe("PAID");
    expect(second.body.data.purchase.outstandingBalance).toBe(0);
  });

  it("reverses a payment without deleting it", async () => {
    const purchase = (await post("/api/v1/local-purchases").send(localPurchaseBody()).expect(201)).body.data;
    const payment = (await post("/api/v1/purchase-payments").send({
      purchaseId: purchase.id, amount: 830_000, paymentDate: "2026-01-13", method: "CASH",
    }).expect(201)).body.data;
    const reversed = await post(`/api/v1/purchase-payments/${payment.id}/reverse`)
      .send({ reason: "Wrong amount entered" }).expect(200);
    expect(reversed.body.data.status).toBe("REVERSED");
    const detail = await agent.get(`/api/v1/local-purchases/${purchase.id}`).expect(200);
    expect(detail.body.data.amountPaid).toBe(0);
    expect(detail.body.data.paymentStatus).toBe("UNPAID");
    expect(detail.body.data.payments).toHaveLength(1);
    await post(`/api/v1/purchase-payments/${payment.id}/reverse`).send({ reason: "Again" }).expect(409);
  });
});

describe("sales: all four scenarios with manual calculations", () => {
  async function buyAuction() {
    return (await post("/api/v1/auction-purchases").send(auctionPurchaseBody()).expect(201)).body.data;
  }
  async function buyLocal() {
    return (await post("/api/v1/local-purchases").send(localPurchaseBody()).expect(201)).body.data;
  }

  it("A: auction purchase (¥1,060,000) → auction sale profit", async () => {
    const purchase = await buyAuction();
    // Gross 1,400,000 − (20,000 commission + 10,000 fees) = net 1,370,000
    // Profit = 1,370,000 − 1,060,000 = 310,000; margin = 310,000/1,370,000 = 22.63%
    const sale = (await post("/api/v1/auction-sales").send({
      vehicleId: purchase.vehicle.id, saleDate: "2026-02-01", auctionHouse: "USS Nagoya",
      auctionLotNumber: "777", grossPrice: 1_400_000, sellerCommission: 20_000, sellingFees: 10_000,
    }).expect(201)).body.data;
    expect(sale.netProceeds).toBe(1_370_000);
    expect(sale.profitLoss).toBe(310_000);
    expect(sale.profitMarginPercent).toBe(22.63);
    expect(sale.profitStatus).toBe("PROFIT");
    expect(sale.vehicle.status).toBe("SOLD");
    expect(sale.outstandingBalance).toBe(1_370_000);
  });

  it("B: auction purchase → local sale at a loss", async () => {
    const purchase = await buyAuction();
    // Gross 900,000 − 10,000 expenses = net 890,000; loss = 890,000 − 1,060,000 = −170,000
    const sale = (await post("/api/v1/local-sales").send({
      vehicleId: purchase.vehicle.id, saleDate: "2026-02-02", buyerName: "Osaka Cars",
      grossPrice: 900_000, otherExpenses: 10_000,
    }).expect(201)).body.data;
    expect(sale.profitLoss).toBe(-170_000);
    expect(sale.profitStatus).toBe("LOSS");
  });

  it("C: local purchase (¥830,000) → auction sale break-even", async () => {
    const purchase = await buyLocal();
    // Gross 860,000 − 30,000 fees = net 830,000; profit = 0
    const sale = (await post("/api/v1/auction-sales").send({
      vehicleId: purchase.vehicle.id, saleDate: "2026-02-03", auctionHouse: "TAA Kanto",
      grossPrice: 860_000, sellingFees: 30_000,
    }).expect(201)).body.data;
    expect(sale.profitLoss).toBe(0);
    expect(sale.profitStatus).toBe("BREAK_EVEN");
    expect(sale.profitMarginPercent).toBe(0);
  });

  it("D: local purchase → local sale with partial receipt", async () => {
    const purchase = await buyLocal();
    const sale = (await post("/api/v1/local-sales").send({
      vehicleId: purchase.vehicle.id, saleDate: "2026-02-04", buyerName: "Kyoto Auto",
      grossPrice: 1_000_000, otherExpenses: 0,
      initialPayment: { amount: 400_000, paymentDate: "2026-02-04", method: "BANK_TRANSFER" },
    }).expect(201)).body.data;
    expect(sale.profitLoss).toBe(170_000);
    expect(sale.amountReceived).toBe(400_000);
    expect(sale.outstandingBalance).toBe(600_000);
    expect(sale.paymentStatus).toBe("PARTIALLY_PAID");

    const payment = (await post("/api/v1/sale-payments").send({
      saleId: sale.id, amount: 600_000, paymentDate: "2026-02-10", method: "CASH",
      idempotencyKey: "sale-pay-0001",
    }).expect(201)).body.data;
    expect(payment.sale.paymentStatus).toBe("PAID");
    await post("/api/v1/sale-payments").send({
      saleId: sale.id, amount: 1, paymentDate: "2026-02-11", method: "CASH",
    }).expect(400);
  });

  it("rejects selling a sold vehicle and duplicate sale submissions", async () => {
    const purchase = await buyLocal();
    const body = {
      vehicleId: purchase.vehicle.id, saleDate: "2026-02-05", buyerName: "Buyer",
      grossPrice: 900_000, idempotencyKey: "sale-key-0001",
    };
    const first = await post("/api/v1/local-sales").send(body).expect(201);
    const duplicate = await post("/api/v1/local-sales").send(body).expect(200);
    expect(duplicate.body.data.id).toBe(first.body.data.id);
    const second = await post("/api/v1/auction-sales").send({
      vehicleId: purchase.vehicle.id, saleDate: "2026-02-06", auctionHouse: "USS",
      grossPrice: 950_000,
    }).expect(409);
    expect(second.body.code).toBe("VEHICLE_NOT_AVAILABLE");
    expect(await Sale.countDocuments({ status: "ACTIVE" })).toBe(1);
  });

  it("sale cancellation restores stock only after payments are reversed", async () => {
    const purchase = await buyLocal();
    const sale = (await post("/api/v1/local-sales").send({
      vehicleId: purchase.vehicle.id, saleDate: "2026-02-07", buyerName: "Buyer",
      grossPrice: 900_000,
      initialPayment: { amount: 100_000, paymentDate: "2026-02-07", method: "CASH" },
    }).expect(201)).body.data;
    await post(`/api/v1/local-sales/${sale.id}/cancel`).send({ reason: "Buyer withdrew" }).expect(409);
    const detail = await agent.get(`/api/v1/local-sales/${sale.id}`).expect(200);
    const paymentId = detail.body.data.payments[0].id as string;
    await post(`/api/v1/sale-payments/${paymentId}/reverse`).send({ reason: "Refund to buyer" }).expect(200);
    await post(`/api/v1/local-sales/${sale.id}/cancel`).send({ reason: "Buyer withdrew" }).expect(200);
    const vehicle = await agent.get(`/api/v1/vehicles/${purchase.vehicle.id}`).expect(200);
    expect(vehicle.body.data.status).toBe("IN_STOCK");
    // Can be sold again after controlled cancellation.
    await post("/api/v1/local-sales").send({
      vehicleId: purchase.vehicle.id, saleDate: "2026-02-08", buyerName: "New Buyer", grossPrice: 920_000,
    }).expect(201);
  });

  it("rejects sale date before purchase date", async () => {
    const purchase = await buyLocal();
    await post("/api/v1/local-sales").send({
      vehicleId: purchase.vehicle.id, saleDate: "2026-01-01", buyerName: "Buyer", grossPrice: 900_000,
    }).expect(400);
  });
});

describe("reports", () => {
  it("aggregates summary, profit/loss and monthly figures from real records", async () => {
    const auction = (await post("/api/v1/auction-purchases").send(auctionPurchaseBody()).expect(201)).body.data;
    const local = (await post("/api/v1/local-purchases").send(localPurchaseBody()).expect(201)).body.data;
    await post("/api/v1/purchase-payments").send({
      purchaseId: auction.id, amount: 1_060_000, paymentDate: "2026-01-11", method: "BANK_TRANSFER",
    }).expect(201);
    await post("/api/v1/auction-sales").send({
      vehicleId: auction.vehicle.id, saleDate: "2026-02-01", auctionHouse: "USS Nagoya",
      grossPrice: 1_400_000, sellerCommission: 20_000, sellingFees: 10_000,
      initialPayment: { amount: 1_370_000, paymentDate: "2026-02-03", method: "BANK_TRANSFER" },
    }).expect(201);
    await post("/api/v1/local-sales").send({
      vehicleId: local.vehicle.id, saleDate: "2026-02-04", buyerName: "Kyoto Auto", grossPrice: 700_000,
    }).expect(201);

    const summary = (await agent.get("/api/v1/reports/trading-summary").expect(200)).body.data;
    expect(summary.cards.totalPurchased).toBe(2);
    expect(summary.cards.auctionPurchases).toBe(1);
    expect(summary.cards.localPurchases).toBe(1);
    expect(summary.cards.totalSold).toBe(2);
    expect(summary.cards.vehiclesInStock).toBe(0);
    expect(summary.cards.totalSalesRevenue).toBe(2_100_000);
    expect(summary.cards.realizedProfit).toBe(310_000);
    expect(summary.cards.realizedLoss).toBe(-130_000);
    expect(summary.cards.realizedProfitLoss).toBe(180_000);
    expect(summary.cards.cashReceived).toBe(1_370_000);
    expect(summary.cards.outstandingReceivables).toBe(700_000);
    expect(summary.cards.outstandingPayables).toBe(830_000);
    expect(summary.sourceVsChannel).toHaveLength(2);

    const pl = (await agent.get("/api/v1/reports/profit-loss").expect(200)).body.data;
    expect(pl.items).toHaveLength(2);
    expect(pl.totals.realizedProfitLoss).toBe(180_000);
    const profitOnly = (await agent.get("/api/v1/reports/profit-loss?profitStatus=PROFIT").expect(200)).body.data;
    expect(profitOnly.items).toHaveLength(1);
    const auctionSource = (await agent.get("/api/v1/reports/profit-loss?source=AUCTION").expect(200)).body.data;
    expect(auctionSource.items[0].purchaseSource).toBe("AUCTION");

    const monthly = (await agent.get("/api/v1/reports/monthly-trading?months=24").expect(200)).body.data;
    const jan = monthly.months.find((m: { month: string }) => m.month === "2026-01");
    const feb = monthly.months.find((m: { month: string }) => m.month === "2026-02");
    expect(jan.purchases).toBe(2);
    expect(feb.sales).toBe(2);
    expect(feb.profitLoss).toBe(180_000);
  });

  it("paginates and filters vehicle inventory", async () => {
    await post("/api/v1/auction-purchases").send(auctionPurchaseBody()).expect(201);
    await post("/api/v1/local-purchases").send(localPurchaseBody()).expect(201);
    const all = (await agent.get("/api/v1/vehicles?limit=1&page=1").expect(200)).body.data;
    expect(all.items).toHaveLength(1);
    expect(all.pagination.total).toBe(2);
    const auctionOnly = (await agent.get("/api/v1/vehicles?purchaseSource=AUCTION").expect(200)).body.data;
    expect(auctionOnly.pagination.total).toBe(1);
  });

  it("writes audit entries for trading events", async () => {
    await post("/api/v1/auction-purchases").send(auctionPurchaseBody()).expect(201);
    const events = await AuditLog.find({ event: "PURCHASE_CREATED" }).lean();
    expect(events).toHaveLength(1);
    expect(mongoose.connection.readyState).toBe(1);
  });
});
