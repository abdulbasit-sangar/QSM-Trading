import { Router } from "express";
import { csrfProtection } from "../../middlewares/csrf.js";
import { loginRateLimiter } from "../../middlewares/rateLimit.js";
import { requireAuth } from "../../middlewares/requireAuth.js";
import { validateBody } from "../../middlewares/validate.js";
import { changePassword, getCsrfToken, login, logout, me } from "./auth.controller.js";
import { changePasswordSchema, loginSchema } from "./auth.validation.js";

export const authRouter = Router();

authRouter.get("/csrf", getCsrfToken);
authRouter.post("/login", loginRateLimiter, csrfProtection, validateBody(loginSchema), login);
authRouter.get("/me", me);
authRouter.post("/logout", requireAuth, csrfProtection, logout);
authRouter.post(
  "/change-password",
  requireAuth,
  csrfProtection,
  validateBody(changePasswordSchema),
  changePassword,
);
