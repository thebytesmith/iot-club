import type { NextFunction, Request, Response } from "express";
import { validationError } from "../lib/errors.js";

function findDangerousKey(value: unknown, path = ""): string | null {
  if (value === null || typeof value !== "object") {
    return null;
  }

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const found = findDangerousKey(value[i], `${path}[${i}]`);
      if (found) {
        return found;
      }
    }
    return null;
  }

  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (key.startsWith("$") || key.includes(".")) {
      return path ? `${path}.${key}` : key;
    }
    const found = findDangerousKey(record[key], path ? `${path}.${key}` : key);
    if (found) {
      return found;
    }
  }

  return null;
}

export function sanitizeMongoOperators(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const bodyDanger = findDangerousKey(req.body);
  if (bodyDanger) {
    next(
      validationError("Invalid characters in request payload", [
        {
          field: bodyDanger,
          message: "Operator keys ($ or .) are not permitted",
        },
      ]),
    );
    return;
  }

  const queryDanger = findDangerousKey(req.query);
  if (queryDanger) {
    next(
      validationError("Invalid characters in query parameters", [
        {
          field: queryDanger,
          message: "Operator keys ($ or .) are not permitted",
        },
      ]),
    );
    return;
  }

  next();
}
