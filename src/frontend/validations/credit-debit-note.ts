import { z } from "zod";

export const noteLineItemSchema = z.object({
  description: z.string().min(1),
  hsCode: z.string().optional().nullable(),
  origin: z.string().optional().nullable(),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0),
  discount: z.number().min(0).optional().nullable(),
  sortOrder: z.number().int().default(0),
});

export const createNoteFromInvoiceSchema = z.object({
  invoiceId: z.string().min(1),
  reason: z.string().min(1, "سبب الإشعار مطلوب"),
  issueDate: z.union([z.string(), z.date()]).optional(),
  items: z.array(noteLineItemSchema).min(1, "سطر واحد على الأقل"),
});

export type NoteLineItemInput = z.infer<typeof noteLineItemSchema>;
export type CreateNoteFromInvoicePayload = z.infer<typeof createNoteFromInvoiceSchema>;
