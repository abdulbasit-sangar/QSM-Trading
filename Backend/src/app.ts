import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { databaseState } from "./database/connection.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";
import { apiRateLimiter } from "./middlewares/rateLimit.js";
import { requestId } from "./middlewares/requestId.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import {
  auctionPurchasesRouter, auctionSalesRouter, localPurchasesRouter, localSalesRouter,
  purchasePaymentsRouter, reportsRouter, salePaymentsRouter, vehiclesRouter,
} from "./modules/trading/trading.routes.js";
import { sendSuccess } from "./utils/response.js";

export const app = express();

app.disable("x-powered-by");
if (env.TRUST_PROXY > 0) {
  app.set("trust proxy", env.TRUST_PROXY);
}

app.use(requestId);
app.use(
  pinoHttp({
    logger,
    genReqId: (req) => (req as express.Request).requestId,
    autoLogging: { ignore: (req) => req.url === "/api/v1/health" },
  }),
);
app.use(helmet());
app.use(compression());
app.use(
  cors({
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "X-CSRF-Token", "X-Request-Id", "Idempotency-Key"],
    origin(origin, callback) {
      // Non-browser clients send no Origin; browser origins must be allowlisted.
      if (!origin || env.corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error("Origin is not allowed by CORS"));
    },
  }),
);
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: false, limit: "100kb" }));
app.use(cookieParser());
app.use("/api/v1", apiRateLimiter);

app.get("/api/v1/health", (_req, res) => {
  sendSuccess(res, 200, "QSM Trading API is running", {
    status: "ok",
    database: databaseState(),
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/vehicles", vehiclesRouter);
app.use("/api/v1/auction-purchases", auctionPurchasesRouter);
app.use("/api/v1/local-purchases", localPurchasesRouter);
app.use("/api/v1/auction-sales", auctionSalesRouter);
app.use("/api/v1/local-sales", localSalesRouter);
app.use("/api/v1/purchase-payments", purchasePaymentsRouter);
app.use("/api/v1/sale-payments", salePaymentsRouter);
app.use("/api/v1/reports", reportsRouter);

app.use(notFoundHandler);
app.use(errorHandler);
