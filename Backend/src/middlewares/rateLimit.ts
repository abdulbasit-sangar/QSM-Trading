import { rateLimit } from "express-rate-limit";
import { env } from "../config/env.js";

export function createLoginRateLimiter(max: number = env.LOGIN_RATE_LIMIT_MAX) {
  return rateLimit({
    windowMs: 15 * 60_000,
    limit: max,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many login attempts. Please try again later.",
      code: "RATE_LIMITED",
    },
  });
}

export const loginRateLimiter = createLoginRateLimiter();

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: env.isTest ? 10000 : 600,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests. Please try again later.",
    code: "RATE_LIMITED",
  },
});
