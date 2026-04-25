import { z } from "zod";

export const purchaseSchema = z.object({
  supplierName: z.string().min(1, "اسم الجهة مطلوب"),
  issueDate: z.string().or(z.date()).transform((val) => new Date(val)),
  currency: z.string().min(1),
  paymentType: z.enum(["PURCHASE_INVOICE", "CUSTOMS", "SALARIES", "OTHER"]).default("PURCHASE_INVOICE"),
  entryType: z.enum(["DEBIT", "CREDIT"]).default("DEBIT"),
  taxRate: z.number().min(0).max(100).default(0),
  /** Amount is final and already includes VAT (if any). */
  totalAmount: z.number().min(0, "المبلغ غير صالح").default(0),
  notes: z.string().optional().nullable(),
});

export type PurchaseFormData = z.infer<typeof purchaseSchema>;

