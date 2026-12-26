import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { ApiPaginationMeta, ApiSuccessResponse } from "@iot-club/shared";
import { getRequestId } from "../middleware/request-id.js";

export function sendSuccess(
  res: Response,
  statusCode: number,
  data: unknown,
  pagination?: ApiPaginationMeta,
): void {
  const payload: ApiSuccessResponse<unknown> = {
    success: true,
    data,
    meta: {
      requestId: getRequestId(res.req),
      ...(pagination ? { pagination } : {}),
    },
  };
  res.status(statusCode).json(payload);
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
): RequestHandler {
  return (req, res, next) => {
    void fn(req, res, next).catch(next);
  };
}

export function extractRequestMeta(req: Request): {
  requestId: string;
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
} {
  const ip = req.ip;
  const ua = req.header("user-agent");
  return {
    requestId: getRequestId(req),
    ...(ip !== undefined ? { ipAddress: ip } : {}),
    ...(ua !== undefined ? { userAgent: ua } : {}),
  };
}
