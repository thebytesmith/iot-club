import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "@iot-club/shared";
import { getEnv } from "../config/env.js";
import { UserSessionModel } from "../db/models/user-session.model.js";
import { UserModel } from "../db/models/user.model.js";
import { verifyAccessToken } from "../lib/crypto.js";
import { forbidden, unauthorized } from "../lib/errors.js";
import {
  getAuthContext,
  setAuthContext,
  type AuthContext,
} from "./request-id.js";

export async function authenticateFromHeader(
  req: Request,
): Promise<AuthContext | null> {
  const authHeader = req.header("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    return null;
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    return null;
  }

  const [user, session] = await Promise.all([
    UserModel.findById(payload.sub)
      .select("_id role status tokenVersion")
      .lean(),
    UserSessionModel.findById(payload.sessionId)
      .select("_id userId revokedAt expiresAt")
      .lean(),
  ]);

  if (
    !user ||
    user.status !== "active" ||
    user.tokenVersion !== payload.tokenVersion
  ) {
    return null;
  }
  if (
    !session ||
    session.userId.toString() !== user._id.toString() ||
    session.revokedAt !== undefined ||
    session.expiresAt <= new Date()
  ) {
    return null;
  }

  return {
    userId: user._id.toString(),
    role: user.role,
    sessionId: payload.sessionId,
    tokenVersion: user.tokenVersion,
  };
}

export function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  void authenticateFromHeader(req)
    .then((context) => {
      if (!context) {
        next(unauthorized("Your session expired. Please sign in again."));
        return;
      }
      setAuthContext(req, context);
      next();
    })
    .catch(next);
}

export function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  void authenticateFromHeader(req)
    .then((context) => {
      if (context) {
        setAuthContext(req, context);
      }
      next();
    })
    .catch(next);
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const auth = getAuthContext(req);
    if (!auth) {
      next(unauthorized());
      return;
    }
    if (!allowedRoles.includes(auth.role)) {
      next(forbidden());
      return;
    }
    next();
  };
}

export function requireSameOrigin(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const env = getEnv();
  const originHeader = req.header("origin");
  const refererHeader = req.header("referer");

  let requestOrigin: string | null = null;
  if (originHeader) {
    try {
      requestOrigin = new URL(originHeader).origin;
    } catch {
      requestOrigin = null;
    }
  } else if (refererHeader) {
    try {
      requestOrigin = new URL(refererHeader).origin;
    } catch {
      requestOrigin = null;
    }
  }

  if (!requestOrigin || !env.allowedCorsOrigins.includes(requestOrigin)) {
    next(
      forbidden(
        "Your request couldn't be verified. Please refresh the page and try again.",
      ),
    );
    return;
  }

  next();
}
