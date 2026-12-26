import type { NextFunction, Request, Response } from "express";
import type { z, ZodError } from "zod";
import type { ApiErrorDetail } from "@iot-club/shared";
import { validationError } from "../lib/errors.js";

export interface ValidationSchemas {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
}

function formatZodError(err: ZodError): ApiErrorDetail[] {
  return err.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join(".") : "payload",
    message: issue.message,
  }));
}

export function validateRequest(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (schemas.params) {
      const parsedParams = schemas.params.safeParse(req.params);
      if (!parsedParams.success) {
        next(
          validationError(
            "Invalid route parameters",
            formatZodError(parsedParams.error),
          ),
        );
        return;
      }
      req.params = parsedParams.data as Record<string, string>;
    }

    if (schemas.query) {
      const parsedQuery = schemas.query.safeParse(req.query);
      if (!parsedQuery.success) {
        next(
          validationError(
            "Invalid query parameters",
            formatZodError(parsedQuery.error),
          ),
        );
        return;
      }
      req.query = parsedQuery.data as Request["query"];
    }

    if (schemas.body) {
      const parsedBody = schemas.body.safeParse(req.body);
      if (!parsedBody.success) {
        next(
          validationError(
            "Validation failed",
            formatZodError(parsedBody.error),
          ),
        );
        return;
      }
      req.body = parsedBody.data;
    }

    next();
  };
}
