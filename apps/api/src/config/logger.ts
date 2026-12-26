import pino from "pino";
import { getEnv } from "./env.js";

let loggerInstance: pino.Logger | null = null;

export function getLogger(): pino.Logger {
  if (loggerInstance) {
    return loggerInstance;
  }
  const env = getEnv();
  loggerInstance = pino({
    level: env.LOG_LEVEL,
    redact: {
      paths: [
        "req.headers.authorization",
        "req.headers.cookie",
        "*.password",
        "*.newPassword",
        "*.currentPassword",
        "*.passwordHash",
        "*.refreshToken",
        "*.token",
      ],
      censor: "[REDACTED]",
    },
  });
  return loggerInstance;
}
