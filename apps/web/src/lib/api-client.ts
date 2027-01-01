import type {
  ApiErrorDetail,
  ApiErrorResponse,
  ApiPaginationMeta,
  ApiSuccessResponse,
} from "@iot-club/shared";
import { webEnv } from "./env";
import { topProgress } from "./topProgress";

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetail[];
  public readonly requestId: string;

  constructor(
    status: number,
    code: string,
    message: string,
    requestId: string,
    details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

export interface ApiErrorState {
  message: string;
  requestId?: string;
}

/** Normalizes an unknown error into an ErrorBanner-compatible state object. */
export function toApiErrorState(
  err: unknown,
  fallbackMessage = "Request failed.",
): ApiErrorState {
  if (err instanceof ApiClientError) {
    const firstDetail = err.details?.[0];
    const detailText = firstDetail
      ? `${firstDetail.field ? `${firstDetail.field}: ` : ""}${firstDetail.message}`
      : undefined;
    const message =
      detailText && !err.message.includes(detailText)
        ? `${err.message} (${detailText})`
        : err.message;
    return { message, requestId: err.requestId };
  }
  return { message: fallbackMessage };
}

let inMemoryAccessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let onAuthInvalidated: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function registerAuthInvalidationHandler(handler: () => void): void {
  onAuthInvalidated = handler;
}

async function attemptTokenRefresh(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${webEnv.VITE_API_BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) {
        setAccessToken(null);
        return null;
      }
      const json = (await response.json()) as ApiSuccessResponse<{
        accessToken: string;
      }>;
      setAccessToken(json.data.accessToken);
      return json.data.accessToken;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export interface ApiResult<T> {
  data: T;
  pagination?: ApiPaginationMeta;
  requestId: string;
}

const REQUEST_TIMEOUT_MS = 65_000;
const MAX_COLD_START_GET_RETRIES = 2;
const COLD_START_STATUSES = new Set([502, 503, 504]);

function isAuthLifecyclePath(path: string): boolean {
  return (
    path.startsWith("/auth/login") ||
    path.startsWith("/auth/register") ||
    path.startsWith("/auth/refresh")
  );
}

function isAbortOrTimeoutError(err: unknown): boolean {
  if (err instanceof DOMException) {
    return err.name === "AbortError" || err.name === "TimeoutError";
  }
  return (
    err instanceof Error &&
    (err.name === "AbortError" || err.name === "TimeoutError")
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (isAbortOrTimeoutError(err)) {
      throw new ApiClientError(
        504,
        "GATEWAY_TIMEOUT",
        "Server is waking up or timed out. Please wait a moment and try again.",
        "timeout",
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchWithAuthAndRetry(
  path: string,
  options: {
    method: string;
    headers: Headers;
    body?: BodyInit | undefined;
    skipAuthRetry?: boolean | undefined;
  },
): Promise<Response> {
  const url = `${webEnv.VITE_API_BASE_URL}${path}`;
  const isIdempotentGet = options.method.toUpperCase() === "GET";

  const executeAttempt = async (): Promise<Response> =>
    fetchWithTimeout(url, {
      method: options.method,
      headers: options.headers,
      credentials: "include",
      ...(options.body !== undefined ? { body: options.body } : {}),
    });

  let response = await executeAttempt();

  if (isIdempotentGet) {
    for (
      let attempt = 1;
      attempt <= MAX_COLD_START_GET_RETRIES &&
      COLD_START_STATUSES.has(response.status);
      attempt += 1
    ) {
      await sleep(attempt * 500);
      response = await executeAttempt();
    }
  }

  if (
    response.status === 401 &&
    !options.skipAuthRetry &&
    !isAuthLifecyclePath(path)
  ) {
    const nextToken = await attemptTokenRefresh();
    if (nextToken) {
      options.headers.set("Authorization", `Bearer ${nextToken}`);
      response = await executeAttempt();
    } else if (onAuthInvalidated) {
      onAuthInvalidated();
    }
  }

  return response;
}

async function throwResponseError(
  response: Response,
  fallbackMessage: string,
): Promise<never> {
  let parsedError: ApiErrorResponse | null = null;
  try {
    parsedError = (await response.json()) as ApiErrorResponse;
  } catch {
    parsedError = null;
  }
  if (parsedError?.error) {
    throw new ApiClientError(
      response.status,
      parsedError.error.code,
      parsedError.error.message,
      parsedError.error.requestId,
      parsedError.error.details,
    );
  }
  if (COLD_START_STATUSES.has(response.status)) {
    throw new ApiClientError(
      response.status,
      "SERVICE_UNAVAILABLE",
      "Server is starting up (cold start). Please wait a few seconds and try again.",
      "cold-start",
    );
  }
  throw new ApiClientError(
    response.status,
    "HTTP_ERROR",
    fallbackMessage,
    "unknown",
  );
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
    body?: unknown;
    isFormData?: boolean;
    skipAuthRetry?: boolean;
    silent?: boolean;
  } = {},
): Promise<ApiResult<T>> {
  const method = options.method ?? "GET";
  const headers = new Headers();

  if (inMemoryAccessToken) {
    headers.set("Authorization", `Bearer ${inMemoryAccessToken}`);
  }

  let fetchBody: BodyInit | undefined;
  if (options.body !== undefined) {
    if (options.isFormData && options.body instanceof FormData) {
      fetchBody = options.body;
    } else {
      headers.set("Content-Type", "application/json");
      fetchBody = JSON.stringify(options.body);
    }
  }

  if (!options.silent) {
    topProgress.start();
  }

  try {
    const response = await fetchWithAuthAndRetry(path, {
      method,
      headers,
      body: fetchBody,
      skipAuthRetry: options.skipAuthRetry,
    });

    if (!response.ok) {
      await throwResponseError(
        response,
        `Request failed with status ${response.status}`,
      );
    }

    const parsed = (await response.json()) as ApiSuccessResponse<T>;
    return {
      data: parsed.data,
      ...(parsed.meta.pagination ? { pagination: parsed.meta.pagination } : {}),
      requestId: parsed.meta.requestId,
    };
  } finally {
    if (!options.silent) {
      topProgress.done();
    }
  }
}

/** Downloads an authenticated CSV attachment directly to the browser. */
export async function downloadCsvFile(
  path: string,
  filename: string,
  options: { silent?: boolean } = {},
): Promise<void> {
  const headers = new Headers();
  const token = getAccessToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  if (!options.silent) {
    topProgress.start();
  }

  try {
    const response = await fetchWithAuthAndRetry(path, {
      method: "GET",
      headers,
    });

    if (!response.ok) {
      await throwResponseError(
        response,
        `Failed to export CSV (status ${response.status})`,
      );
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  } finally {
    if (!options.silent) {
      topProgress.done();
    }
  }
}
