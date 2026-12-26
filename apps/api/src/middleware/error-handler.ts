import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import mongoose from "mongoose";
import {
  ERROR_CODES,
  MAX_IMAGE_UPLOAD_BYTES,
  type ApiErrorResponse,
} from "@iot-club/shared";
import { getLogger } from "../config/logger.js";
import { AppError } from "../lib/errors.js";
import { getRequestId } from "./request-id.js";

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const logger = getLogger();
  const requestId = getRequestId(req);

  if (err instanceof AppError) {
    const body: ApiErrorResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
        requestId,
      },
    };
    res.status(err.statusCode).json(body);
    return;
  }

  if (err instanceof multer.MulterError) {
    const maxLimitLabel = req.originalUrl.includes("/home-config/logo")
      ? "2MB"
      : `${Math.round(MAX_IMAGE_UPLOAD_BYTES / (1024 * 1024))}MB`;
    let message = err.message || "Invalid file upload";
    if (err.code === "LIMIT_FILE_SIZE") {
      message = `Uploaded file exceeds ${maxLimitLabel} limit`;
    } else if (err.code === "LIMIT_UNEXPECTED_FILE") {
      message = err.field
        ? `Unexpected upload field "${err.field}"`
        : "Unexpected upload field";
    }
    const body: ApiErrorResponse = {
      success: false,
      error: {
        code: ERROR_CODES.BAD_REQUEST,
        message,
        requestId,
      },
    };
    res.status(400).json(body);
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    const body: ApiErrorResponse = {
      success: false,
      error: {
        code: ERROR_CODES.VALIDATION_ERROR,
        message: "Invalid identifier format",
        requestId,
      },
    };
    res.status(400).json(body);
    return;
  }

  if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: number }).code === 11000
  ) {
    const body: ApiErrorResponse = {
      success: false,
      error: {
        code: ERROR_CODES.CONFLICT,
        message: "A conflicting record already exists",
        requestId,
      },
    };
    res.status(409).json(body);
    return;
  }

  logger.error(
    { err, requestId, path: req.originalUrl },
    "Unhandled server error",
  );

  const body: ApiErrorResponse = {
    success: false,
    error: {
      code: ERROR_CODES.INTERNAL_ERROR,
      message: "An unexpected error occurred.",
      requestId,
    },
  };
  res.status(500).json(body);
}
