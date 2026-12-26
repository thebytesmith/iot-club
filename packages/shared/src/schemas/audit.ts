import { z } from "zod";
import {
  cursorPaginationQuerySchema,
  isoDateSchema,
  objectIdSchema,
} from "./common.js";

export const auditLogQuerySchema = cursorPaginationQuerySchema
  .extend({
    action: z.string().trim().min(1).max(80).optional(),
    targetType: z.string().trim().min(1).max(80).optional(),
    targetId: z.string().trim().min(1).max(80).optional(),
    actorId: objectIdSchema.optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
  })
  .strict();

export interface AuditLogDto {
  id: string;
  actorId?: string;
  actorRole?: string;
  action: string;
  targetType: string;
  targetId?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  reason?: string;
  requestId: string;
  ipAddress?: string;
  userAgent?: string;
  createdAt: string;
}
