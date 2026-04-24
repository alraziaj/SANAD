import { z } from "zod";

export const purchaseItemSchema = z.object({
  id: z.string().optional(),
  description: z.string().min(1, "الصنف مطلوب"),
  quantity: z.number().positive("الكمية يجب أن تكون أكبر من صفر"),
  unitPrice: z.number().min(0, "السعر يجب أن يكون صفراً أو أكثر"),
  total: z.number().min(0),
  sortOrder: z.number().int().default(0),
});

export const purchaseSchema = z.object({
  supplierName: z.string().min(1, "اسم المورد مطلوب"),
  issueDate: z.string().or(z.date()).transform((val) => new Date(val)),
  currency: z.string().min(1),
  taxRate: z.number().min(0).max(100).default(0),
  notes: z.string().optional().nullable(),
  items: z.array(purchaseItemSchema).min(1, "سطر واحد على الأقل"),
});

export type PurchaseFormData = z.infer<typeof purchaseSchema>;
export type PurchaseItemFormData = z.infer<typeof purchaseItemSchema>;

