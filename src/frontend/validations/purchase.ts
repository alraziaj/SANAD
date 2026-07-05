import { z } from "zod";

const purchaseNonVatLineSchema = z.object({
  description: z.string().min(1, "وصف البند مطلوب"),
  amount: z.number().min(0, "قيمة البند غير صالحة").default(0),
});

export const purchaseSchema = z.object({
  clientId: z.string().optional().nullable(),
  supplierName: z.string().min(1, "اسم الجهة مطلوب"),
  supplierTaxId: z.string().optional().nullable(),
  issueDate: z.string().or(z.date()).transform((val) => new Date(val)),
  currency: z.string().min(1),
  paymentType: z
    .enum([
      "PURCHASE_INVOICE",
      "CUSTOMS",
      "SALARIES",
      "ELECTRICITY",
      "INSURANCE",
      "RENT",
      "AUTHORITY_FEES",
      "CLEARANCE_FEES",
      "OTHER",
    ])
    .default("PURCHASE_INVOICE"),
  entryType: z.enum(["DEBIT", "CREDIT"]).default("DEBIT"),
  taxRate: z.number().min(0).max(100).default(0),
  /**
   * Backward compatible:
   * - If `taxableInputMode`/`taxableAmount` are not provided, we treat `totalAmount` as final inclusive total.
   */
  totalAmount: z.number().min(0, "المبلغ غير صالح").optional(),
  /** How the taxable portion is entered (inclusive total vs VAT-only / non-tax invoice). */
  taxableInputMode: z.enum(["INCLUSIVE_TOTAL", "VAT_ONLY", "NON_TAX_INVOICE"]).optional(),
  /** Value entered for the taxable portion (depends on `taxableInputMode`). */
  taxableAmount: z.number().min(0, "المبلغ غير صالح").optional(),
  /** Extra non-VAT lines that must not affect VAT report. */
  nonVatLines: z.array(purchaseNonVatLineSchema).optional().default([]),
  notes: z.string().optional().nullable(),
  /** When cost center changes: keep existing PUR number or assign next in new center. */
  purchaseNumberMode: z.enum(["keep", "reassign"]).optional(),
});

export type PurchaseFormData = z.infer<typeof purchaseSchema>;

