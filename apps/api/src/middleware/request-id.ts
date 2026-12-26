import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "@iot-club/shared";
import { unauthorized } from "../lib/errors.js";

export interface AuthContext {
  userId: string;
  role: UserRole;
  sessionId: string;
  tokenVersion: number;
}

const requestIdMap = new WeakMap<Request, string>();
const authContextMap = new WeakMap<Request, AuthContext>();

export function getRequestId(req: Request): string {
  return requestIdMap.get(req) ?? "unknown";
}

export function setAuthContext(req: Request, auth: AuthContext): void {
  authContextMap.set(req, auth);
}

export function getAuthContext(req: Request): AuthContext | undefined {
  return authContextMap.get(req);
}

export function requireAuthContext(req: Request): AuthContext {
  const ctx = authContextMap.get(req);
  if (!ctx) {
    throw unauthorized();
  }
  return ctx;
}

export function requestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const incoming = req.header("x-request-id");
  const requestId =
    incoming && /^[a-zA-Z0-9_-]{8,64}$/.test(incoming)
      ? incoming
      : crypto.randomUUID();

  requestIdMap.set(req, requestId);
  res.setHeader("X-Request-Id", requestId);
  next();
}
