import { z } from "zod";
import { httpsUrlSchema } from "./common.js";

export const UPI_REFERENCE_REGEX = /^\d{12}$/;
export const UPI_REFERENCE_ERROR =
  "Enter a valid 12-digit UPI Reference Number";

export const upiReferenceSchema = z
  .string()
  .trim()
  .regex(UPI_REFERENCE_REGEX, UPI_REFERENCE_ERROR);

export const optionalUpiReferenceSchema = z
  .string()
  .trim()
  .pipe(z.union([z.literal(""), upiReferenceSchema]))
  .optional()
  .transform((val) => (val === "" ? undefined : val));

export function validatePaymentConfig(
  data: {
    requiresPayment?: boolean | undefined;
    feeAmount?: number | null | undefined;
    upiId?: string | null | undefined;
    bankingName?: string | null | undefined;
  },
  ctx: z.RefinementCtx,
): void {
  if (!data.requiresPayment) {
    return;
  }
  if (data.feeAmount == null || data.feeAmount <= 0) {
    ctx.addIssue({
      code: "custom",
      message: "Fee amount must be a positive number when payment is required",
      path: ["feeAmount"],
    });
  }
  if (!data.upiId || data.upiId.trim().length < 3) {
    ctx.addIssue({
      code: "custom",
      message: "UPI ID is required when payment is required",
      path: ["upiId"],
    });
  }
  if (!data.bankingName || data.bankingName.trim().length < 2) {
    ctx.addIssue({
      code: "custom",
      message: "Banking name is required when payment is required",
      path: ["bankingName"],
    });
  }
}

export const paymentConfigShape = {
  requiresPayment: z.boolean().default(false),
  feeAmount: z.coerce
    .number()
    .positive("Fee amount must be positive")
    .max(1_000_000)
    .nullable()
    .optional(),
  upiId: z.string().trim().min(3).max(120).nullable().optional(),
  bankingName: z.string().trim().min(2).max(120).nullable().optional(),
  paymentQrUrl: httpsUrlSchema.nullable().optional(),
  paymentInstructions: z.string().trim().max(500).nullable().optional(),
};

export const paymentConfigSchema = z
  .object(paymentConfigShape)
  .strict()
  .superRefine((data, ctx) => {
    validatePaymentConfig(data, ctx);
  });

export interface PaymentConfigDto {
  requiresPayment: boolean;
  feeAmount?: number;
  upiId?: string;
  bankingName?: string;
  paymentQrUrl?: string;
  paymentInstructions?: string;
}

export const verifyPaymentSchema = z
  .object({
    action: z.enum(["confirm", "reject", "flag_hold"]),
    rejectionReason: z.string().trim().max(500).optional(),
    adminNote: z.string().trim().max(500).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.action === "reject" &&
      (!data.rejectionReason || data.rejectionReason.trim().length < 3)
    ) {
      ctx.addIssue({
        code: "custom",
        message:
          "Rejection reason (at least 3 characters) is required when rejecting a payment",
        path: ["rejectionReason"],
      });
    }
  });
