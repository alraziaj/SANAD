import { z } from "zod";

const movementItemSchema = z.object({
  description: z.string().trim().min(1, "أدخل وصف البند."),
  quantity: z.coerce.number().positive("الكمية يجب أن تكون أكبر من صفر."),
});

export const receiveStoreGoodsSchema = z
  .object({
    storeId: z.string().trim().min(1, "اختر المستودع."),
    clientName: z.string().trim().min(1, "أدخل اسم العميل."),
    movementDate: z.string().trim().min(1, "أدخل التاريخ."),
    invoiceId: z.string().trim().optional().nullable(),
    items: z.array(movementItemSchema).default([]),
    notes: z.string().trim().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    const hasInvoice = Boolean(data.invoiceId?.trim());
    if (!hasInvoice && data.items.length < 1) {
      ctx.addIssue({
        code: "custom",
        message: "أضف بنداً واحداً على الأقل.",
        path: ["items"],
      });
    }
  });

export const assignInvoiceToStoreSchema = z.object({
  invoiceId: z.string().trim().min(1),
  storeId: z.string().trim().min(1),
});

export const updateStoreMovementSchema = z.object({
  clientName: z.string().trim().min(1, "أدخل اسم العميل."),
  movementDate: z.string().trim().min(1, "أدخل التاريخ."),
  notes: z.string().trim().optional().nullable(),
  items: z.array(movementItemSchema).default([]),
});

export type ReceiveStoreGoodsInput = z.infer<typeof receiveStoreGoodsSchema>;
export type UpdateStoreMovementInput = z.infer<typeof updateStoreMovementSchema>;
