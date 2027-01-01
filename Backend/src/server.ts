import { app } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { connectDatabase, disconnectDatabase } from "./database/connection.js";
import { Admin } from "./models/Admin.js";
import { AuditLog } from "./models/AuditLog.js";
import { Session } from "./models/Session.js";
import {
  Counter, Purchase, PurchasePayment, Sale, SalePayment, Vehicle, VehicleHistory,
} from "./models/trading.js";

async function start(): Promise<void> {
  await connectDatabase();
  // Ensure indexes exist before accepting traffic (also runs in production,
  // where Mongoose autoIndex is disabled).
  await Promise.all([
    Admin.createIndexes(), Session.createIndexes(), AuditLog.createIndexes(),
    Vehicle.createIndexes(), Purchase.createIndexes(), Sale.createIndexes(),
    PurchasePayment.createIndexes(), SalePayment.createIndexes(),
    VehicleHistory.createIndexes(), Counter.createIndexes(),
  ]);

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, environment: env.NODE_ENV }, "QSM Trading API started");
  });

  let shuttingDown = false;
  const shutdown = (signal: string): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, "Shutting down gracefully");

    server.close(() => {
      disconnectDatabase()
        .then(() => process.exit(0))
        .catch((error: unknown) => {
          logger.error({ err: error }, "Error during shutdown");
          process.exit(1);
        });
    });

    setTimeout(() => process.exit(1), 15_000).unref();
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

process.on("unhandledRejection", (reason) => {
  logger.error({ err: reason }, "Unhandled promise rejection");
  process.exit(1);
});

process.on("uncaughtException", (error) => {
  logger.error({ err: error }, "Uncaught exception");
  process.exit(1);
});

start().catch((error: unknown) => {
  logger.error({ err: error }, "Failed to start QSM Trading API");
  process.exit(1);
});
