import type { ErrorCode } from "./enums.js";

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  code: ErrorCode;
  message: string;
  details?: ApiErrorDetail[];
  requestId: string;
}

export interface ApiPaginationMeta {
  nextCursor: string | null;
  hasMore: boolean;
  total?: number;
}

export interface ApiMeta {
  requestId: string;
  pagination?: ApiPaginationMeta;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorBody;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;
