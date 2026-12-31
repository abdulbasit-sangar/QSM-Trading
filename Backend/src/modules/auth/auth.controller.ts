import type { NextFunction, Request, Response } from "express";
import { env } from "../../config/env.js";
import { SESSION_COOKIE_NAME } from "../../constants/auth.js";
import { generateCsrfToken } from "../../middlewares/csrf.js";
import { AppError } from "../../utils/AppError.js";
import { sendSuccess } from "../../utils/response.js";
import {
  changeAdminPassword,
  getAdminBySessionToken,
  loginAdmin,
  logoutAdmin,
} from "./auth.service.js";
import type { RequestContext } from "./auth.types.js";
import type { ChangePasswordInput, LoginInput } from "./auth.validation.js";

function contextFrom(req: Request): RequestContext {
  return {
    requestId: req.requestId,
    ipAddress: req.ip ?? null,
    userAgent: req.header("user-agent")?.slice(0, 512) ?? null,
  };
}

function sessionCookieOptions(expires?: Date) {
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.COOKIE_SAMESITE,
    path: "/",
    ...(expires ? { expires } : {}),
  } as const;
}

export function getCsrfToken(req: Request, res: Response): void {
  const csrfToken = generateCsrfToken(req, res);
  sendSuccess(res, 200, "CSRF token issued", { csrfToken });
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await loginAdmin(req.body as LoginInput, contextFrom(req));
    res.cookie(SESSION_COOKIE_NAME, result.sessionToken, sessionCookieOptions(result.expiresAt));
    sendSuccess(res, 200, "Login successful", { admin: result.admin });
  } catch (error) {
    next(error);
  }
}

export async function me(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const result = token ? await getAdminBySessionToken(token) : null;
    if (!result) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication required");
    }
    sendSuccess(res, 200, "Authenticated admin retrieved", { admin: result.admin });
  } catch (error) {
    next(error);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.admin || !req.sessionId) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication required");
    }
    await logoutAdmin(req.sessionId, req.admin.id, contextFrom(req));
    res.clearCookie(SESSION_COOKIE_NAME, sessionCookieOptions());
    sendSuccess(res, 200, "Logout successful");
  } catch (error) {
    next(error);
  }
}

export async function changePassword(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.admin) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication required");
    }
    await changeAdminPassword(req.admin.id, req.body as ChangePasswordInput, contextFrom(req));
    res.clearCookie(SESSION_COOKIE_NAME, sessionCookieOptions());
    sendSuccess(res, 200, "Password changed. Please sign in again.");
  } catch (error) {
    next(error);
  }
}
