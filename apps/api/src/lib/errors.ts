import {
  ERROR_CODES,
  type ApiErrorDetail,
  type ErrorCode,
} from "@iot-club/shared";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly details?: ApiErrorDetail[];

  constructor(
    statusCode: number,
    code: ErrorCode,
    message: string,
    details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

export function badRequest(
  message: string,
  details?: ApiErrorDetail[],
): AppError {
  return new AppError(400, ERROR_CODES.BAD_REQUEST, message, details);
}

export function validationError(
  message: string,
  details?: ApiErrorDetail[],
): AppError {
  return new AppError(400, ERROR_CODES.VALIDATION_ERROR, message, details);
}

export function unauthorized(message = "Authentication required"): AppError {
  return new AppError(401, ERROR_CODES.UNAUTHORIZED, message);
}

export function forbidden(
  message = "You do not have permission to perform this action",
): AppError {
  return new AppError(403, ERROR_CODES.FORBIDDEN, message);
}

export function notFound(message = "Resource not found"): AppError {
  return new AppError(404, ERROR_CODES.NOT_FOUND, message);
}

export function conflict(message: string): AppError {
  return new AppError(409, ERROR_CODES.CONFLICT, message);
}

export function serviceUnavailable(message = "Service unavailable"): AppError {
  return new AppError(503, ERROR_CODES.SERVICE_UNAVAILABLE, message);
}
