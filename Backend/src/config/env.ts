import "dotenv/config";
import { z } from "zod";

const booleanFromString = z
  .enum(["true", "false", ""])
  .optional()
  .transform((value) => (value === undefined || value === "" ? undefined : value === "true"));

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z
    .string()
    .min(1, "MONGODB_URI is required")
    .refine(
      (value) => value.startsWith("mongodb://") || value.startsWith("mongodb+srv://"),
      "MONGODB_URI must be a valid MongoDB connection string",
    ),
  CORS_ORIGINS: z.string().default("http://localhost:5173"),
  CSRF_SECRET: z.string().min(32, "CSRF_SECRET must be at least 32 characters"),
  COOKIE_SECURE: booleanFromString,
  COOKIE_SAMESITE: z.enum(["lax", "strict", "none"]).default("lax"),
  SESSION_TTL_HOURS: z.coerce.number().positive().max(24 * 30).default(12),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(5),
  LOGIN_LOCK_MINUTES: z.coerce.number().int().min(1).max(24 * 60).default(15),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10000).default(20),
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid environment configuration: ${issues}`);
}

const raw = parsed.data;

if (raw.COOKIE_SAMESITE === "none" && raw.COOKIE_SECURE === false) {
  throw new Error("COOKIE_SAMESITE=none requires COOKIE_SECURE=true (HTTPS).");
}

export const env = {
  ...raw,
  isProduction: raw.NODE_ENV === "production",
  isTest: raw.NODE_ENV === "test",
  corsOrigins: raw.CORS_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  cookieSecure: raw.COOKIE_SECURE ?? raw.NODE_ENV === "production",
};
