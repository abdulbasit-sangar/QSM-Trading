import { Router, type NextFunction, type Request, type Response } from "express";
import { csrfProtection } from "../../middlewares/csrf.js";
import { requireAuth } from "../../middlewares/requireAuth.js";
import { sendSuccess } from "../../utils/response.js";
import * as service from "./trading.service.js";
import {
  cancelSaleSchema, createPaymentSchema, createPurchaseSchema, createSaleSchema,
  createVehicleSchema, reversalSchema, updatePurchaseSchema, updateVehicleSchema,
  type CreatePaymentInput, type CreatePurchaseInput, type CreateSaleInput,
} from "./trading.validation.js";

type Handler = (req: Request, res: Response) => Promise<unknown>;
const wrap = (handler: Handler) => (req: Request, res: Response, next: NextFunction) => {
  handler(req, res).catch(next);
};
const actor = (req: Request) => ({ id: req.admin!.id, adminName: req.admin!.adminName });
const query = (req: Request) => req.query as service.ListQuery;
const param = (req: Request, name: string) => String(req.params[name]);
const parse = <T,>(schema: { parse: (value: unknown) => unknown }, req: Request): T =>
  schema.parse(req.body) as T;
const withIdempotency = (req: Request) => {
  const header = req.headers["idempotency-key"];
  if (typeof header === "string" && header.trim() && !req.body?.idempotencyKey) {
    req.body = { ...req.body, idempotencyKey: header.trim() };
  }
};

function purchaseRouter(source: "AUCTION" | "LOCAL_MARKET", label: string): Router {
  const router = Router();
  router.use(requireAuth);
  router.get("/", wrap(async (req, res) => sendSuccess(res, 200, `${label} retrieved`, await service.listPurchases(source, query(req)))));
  router.get("/:id", wrap(async (req, res) => sendSuccess(res, 200, `${label.slice(0, -1)} retrieved`, await service.getPurchase(source, param(req, "id")))));
  router.post("/", csrfProtection, wrap(async (req, res) =>
    sendSuccess(res, 201, `${label.slice(0, -1)} created`, await service.createPurchase(actor(req), source, parse<CreatePurchaseInput>(createPurchaseSchema, req)))));
  router.patch("/:id", csrfProtection, wrap(async (req, res) =>
    sendSuccess(res, 200, `${label.slice(0, -1)} updated`, await service.updatePurchase(actor(req), source, param(req, "id"), parse<Record<string, unknown>>(updatePurchaseSchema, req)))));
  return router;
}

function saleRouter(channel: "AUCTION" | "LOCAL_MARKET", label: string): Router {
  const router = Router();
  router.use(requireAuth);
  router.get("/", wrap(async (req, res) => sendSuccess(res, 200, `${label} retrieved`, await service.listSales(channel, query(req)))));
  router.get("/:id", wrap(async (req, res) => sendSuccess(res, 200, `${label.slice(0, -1)} retrieved`, await service.getSale(channel, param(req, "id")))));
  router.post("/", csrfProtection, wrap(async (req, res) => {
    withIdempotency(req);
    const { sale, duplicate } = await service.createSale(actor(req), channel, parse<CreateSaleInput>(createSaleSchema, req));
    sendSuccess(res, duplicate ? 200 : 201, duplicate ? "Sale already recorded (duplicate submission ignored)" : `${label.slice(0, -1)} created`, sale);
  }));
  router.post("/:id/cancel", csrfProtection, wrap(async (req, res) =>
    sendSuccess(res, 200, "Sale cancelled and vehicle returned to stock", await service.cancelSale(actor(req), channel, param(req, "id"), parse<{ reason: string }>(cancelSaleSchema, req).reason))));
  return router;
}

export const vehiclesRouter = Router();
vehiclesRouter.use(requireAuth);
vehiclesRouter.get("/", wrap(async (req, res) => sendSuccess(res, 200, "Vehicles retrieved", await service.listVehicles(query(req)))));
vehiclesRouter.get("/vin/:vin", wrap(async (req, res) => sendSuccess(res, 200, "Vehicle retrieved", await service.getVehicleByVin(param(req, "vin")))));
vehiclesRouter.get("/:id", wrap(async (req, res) => sendSuccess(res, 200, "Vehicle retrieved", await service.getVehicle(param(req, "id")))));
vehiclesRouter.post("/", csrfProtection, wrap(async (req, res) =>
  sendSuccess(res, 201, "Vehicle registered", await service.createVehicle(actor(req), parse<Record<string, unknown>>(createVehicleSchema, req)))));
vehiclesRouter.patch("/:id", csrfProtection, wrap(async (req, res) =>
  sendSuccess(res, 200, "Vehicle updated", await service.updateVehicle(actor(req), param(req, "id"), parse<Record<string, unknown>>(updateVehicleSchema, req)))));

export const auctionPurchasesRouter = purchaseRouter("AUCTION", "Auction purchases");
export const localPurchasesRouter = purchaseRouter("LOCAL_MARKET", "Local purchases");
export const auctionSalesRouter = saleRouter("AUCTION", "Auction sales");
export const localSalesRouter = saleRouter("LOCAL_MARKET", "Local sales");

export const purchasePaymentsRouter = Router();
purchasePaymentsRouter.use(requireAuth);
purchasePaymentsRouter.get("/", wrap(async (req, res) => sendSuccess(res, 200, "Purchase payments retrieved", await service.listPurchasePayments(query(req)))));
purchasePaymentsRouter.post("/", csrfProtection, wrap(async (req, res) => {
  withIdempotency(req);
  const { payment, duplicate } = await service.createPurchasePayment(actor(req), parse<CreatePaymentInput>(createPaymentSchema, req));
  sendSuccess(res, duplicate ? 200 : 201, duplicate ? "Payment already recorded (duplicate submission ignored)" : "Purchase payment recorded", payment);
}));
purchasePaymentsRouter.post("/:id/reverse", csrfProtection, wrap(async (req, res) =>
  sendSuccess(res, 200, "Purchase payment reversed", await service.reversePayment(actor(req), "purchase", param(req, "id"), parse<{ reason: string }>(reversalSchema, req).reason))));

export const salePaymentsRouter = Router();
salePaymentsRouter.use(requireAuth);
salePaymentsRouter.get("/", wrap(async (req, res) => sendSuccess(res, 200, "Sale payments retrieved", await service.listSalePayments(query(req)))));
salePaymentsRouter.post("/", csrfProtection, wrap(async (req, res) => {
  withIdempotency(req);
  const { payment, duplicate } = await service.createSalePayment(actor(req), parse<CreatePaymentInput>(createPaymentSchema, req));
  sendSuccess(res, duplicate ? 200 : 201, duplicate ? "Payment already recorded (duplicate submission ignored)" : "Sale payment recorded", payment);
}));
salePaymentsRouter.post("/:id/reverse", csrfProtection, wrap(async (req, res) =>
  sendSuccess(res, 200, "Sale payment reversed", await service.reversePayment(actor(req), "sale", param(req, "id"), parse<{ reason: string }>(reversalSchema, req).reason))));

export const reportsRouter = Router();
reportsRouter.use(requireAuth);
reportsRouter.get("/profit-loss", wrap(async (req, res) => sendSuccess(res, 200, "Profit and loss report retrieved", await service.profitLossReport(query(req)))));
reportsRouter.get("/trading-summary", wrap(async (req, res) => sendSuccess(res, 200, "Trading summary retrieved", await service.tradingSummary(query(req)))));
reportsRouter.get("/monthly-trading", wrap(async (req, res) => sendSuccess(res, 200, "Monthly trading retrieved", await service.monthlyTrading(query(req)))));
