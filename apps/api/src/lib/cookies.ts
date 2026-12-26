import type { Response } from "express";
import { getEnv } from "../config/env.js";

function getRefreshCookieOptions() {
  const env = getEnv();
  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production" || env.COOKIE_SECURE,
    sameSite: "strict" as const,
    path: "/api/v1/auth",
  };
}

export function setRefreshCookie(
  res: Response,
  token: string,
  expiresAt: Date,
): void {
  res.cookie("refreshToken", token, {
    ...getRefreshCookieOptions(),
    expires: expiresAt,
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie("refreshToken", getRefreshCookieOptions());
}
