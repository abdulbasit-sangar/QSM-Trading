import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { AppError } from "../utils/AppError.js";

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    message: "Resource not found",
    code: "NOT_FOUND",
    requestId: req.requestId,
  });
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

function isCsrfError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    String((error as { code?: unknown }).code).startsWith("EBADCSRF")
  );
}

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
      code: error.code,
      ...(error.details === undefined ? {} : { details: error.details }),
      requestId: req.requestId,
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: "Validation failed",
      code: "VALIDATION_ERROR",
      details: error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
      requestId: req.requestId,
    });
    return;
  }

  if (isCsrfError(error)) {
    res.status(403).json({
      success: false,
      message: "Invalid or missing CSRF token",
      code: "CSRF_VALIDATION_FAILED",
      requestId: req.requestId,
    });
    return;
  }

  if (isDuplicateKeyError(error)) {
    res.status(409).json({
      success: false,
      message: "A record with the same unique value already exists",
      code: "DUPLICATE_RECORD",
      requestId: req.requestId,
    });
    return;
  }

  const statusCode =
    typeof error === "object" && error !== null && "status" in error
      ? Number((error as { status?: unknown }).status)
      : 500;

  if (statusCode === 400) {
    res.status(400).json({
      success: false,
      message: "Malformed request",
      code: "BAD_REQUEST",
      requestId: req.requestId,
    });
    return;
  }

  if (statusCode === 413) {
    res.status(413).json({
      success: false,
      message: "Request body is too large",
      code: "PAYLOAD_TOO_LARGE",
      requestId: req.requestId,
    });
    return;
  }

  logger.error({ err: error, requestId: req.requestId }, "Unhandled error");

  res.status(500).json({
    success: false,
    message: "Internal server error",
    code: "INTERNAL_ERROR",
    requestId: req.requestId,
    ...(env.isProduction || !(error instanceof Error)
      ? {}
      : { details: error.message }),
  });
}
