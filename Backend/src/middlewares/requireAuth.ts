import type { NextFunction, Request, Response } from "express";
import { SESSION_COOKIE_NAME } from "../constants/auth.js";
import { getAdminBySessionToken } from "../modules/auth/auth.service.js";
import { AppError } from "../utils/AppError.js";

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const result = token ? await getAdminBySessionToken(token) : null;

    if (!result) {
      next(new AppError(401, "UNAUTHENTICATED", "Authentication required"));
      return;
    }

    req.admin = {
      id: result.admin.id,
      adminName: result.admin.adminName,
      role: result.admin.role,
    };
    req.sessionId = result.sessionId;
    next();
  } catch (error) {
    next(error);
  }
}
