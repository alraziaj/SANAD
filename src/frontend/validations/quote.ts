import { z } from "zod";

export const quoteItemInputSchema = z.object({
  id: z.string().optional(),
  description: z.string().min(1, "الوصف مطلوب"),
  hsCode: z.string().min(1, "رمز HS مطلوب"),
  origin: z.string().min(1, "أصل البضاعة مطلوب"),
  quantity: z.number().positive("الكمية يجب أن تكون أكبر من صفر"),
  unitPrice: z.number().min(0, "سعر الوحدة يجب أن يكون صفراً أو أكثر"),
  sortOrder: z.number().int().optional(),
});

export const quoteSchema = z.object({
  clientId: z.string().min(1, "العميل مطلوب"),
  validUntil: z.string().or(z.date()).transform((val) => new Date(val)),
  issueDate: z.string().or(z.date()).transform((val) => new Date(val)).optional(),
  currency: z.string().min(1),
  taxRate: z.number().min(0).max(100).default(0),
  notes: z.string().optional().nullable(),
  terms: z.string().optional().nullable(),
  totalWeight: z.number().min(0, "الوزن الإجمالي مطلوب"),
  fromCountry: z.string().min(1, "من: الدولة مطلوبة"),
  fromCity: z.string().min(1, "من: المدينة مطلوبة"),
  toCountry: z.string().min(1, "إلى: الدولة مطلوبة"),
  toCity: z.string().min(1, "إلى: المدينة مطلوبة"),
  items: z.array(quoteItemInputSchema).min(1, "سطر واحد على الأقل"),
  /** عند الإنشاء من طلب الموقع — يُحدَّث حالة الطلب إلى CONVERTED بعد نجاح الإنشاء */
  websiteOrderRequestId: z.string().min(1).optional(),
});

export type QuoteFormData = z.infer<typeof quoteSchema>;
export type QuoteItemFormData = z.infer<typeof quoteItemInputSchema>;
