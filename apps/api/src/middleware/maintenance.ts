import type { NextFunction, Request, Response } from "express";
import { canBypassMaintenance } from "@iot-club/shared";
import { isMaintenanceEnabled } from "../services/home-config.service.js";
import { authenticateFromHeader } from "./auth.js";
import { getAuthContext, setAuthContext } from "./request-id.js";

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const ALWAYS_ALLOWED_EXACT = new Set([
  "/api/v1/health",
  "/api/v1/site/status",
  "/api/v1/auth/login",
  "/api/v1/auth/logout",
  "/api/v1/auth/me",
  "/api/v1/auth/refresh",
]);

function isAlwaysAllowedPath(path: string): boolean {
  if (ALWAYS_ALLOWED_EXACT.has(path)) {
    return true;
  }
  return path.startsWith("/api/v1/health/");
}

/**
 * Blocks unauthenticated and non-privileged write requests (including signup
 * and registration endpoints) with 503 when maintenance mode is active, while
 * keeping health, status, auth session endpoints, and privileged staff
 * operations accessible.
 */
export function maintenanceWriteGuard(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!WRITE_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  if (isAlwaysAllowedPath(req.path)) {
    next();
    return;
  }

  void (async () => {
    const enabled = await isMaintenanceEnabled();
    if (!enabled) {
      next();
      return;
    }

    let auth = getAuthContext(req);
    if (!auth) {
      const resolved = await authenticateFromHeader(req);
      if (resolved) {
        auth = resolved;
        setAuthContext(req, resolved);
      }
    }

    if (canBypassMaintenance(auth)) {
      next();
      return;
    }

    res.status(503).json({
      success: false,
      error: {
        code: "MAINTENANCE_MODE",
        message:
          "The portal is currently under maintenance. Please try again shortly.",
      },
    });
  })().catch(next);
}
