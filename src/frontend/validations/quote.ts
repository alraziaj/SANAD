import { z } from "zod";

export const quoteItemInputSchema = z.object({
  id: z.string().optional(),
  description: z.string().min(1, "الوصف مطلوب"),
  hsCode: z.string().default(""),
  origin: z.string().default(""),
  quantity: z.number().positive("الكمية يجب أن تكون أكبر من صفر"),
  unitPrice: z.number().min(0, "سعر الوحدة يجب أن يكون صفراً أو أكثر"),
  sortOrder: z.number().int().optional(),
});

export const quoteSchema = z.object({
  isInternational: z.boolean().default(false),
  clientId: z.string().min(1, "العميل مطلوب"),
  validUntil: z.string().or(z.date()).transform((val) => new Date(val)),
  issueDate: z.string().or(z.date()).transform((val) => new Date(val)).optional(),
  currency: z.string().min(1),
  taxRate: z.number().min(0).max(100).default(0),
  notes: z.string().optional().nullable(),
  terms: z.string().optional().nullable(),
  totalWeight: z.number().min(0).default(0),
  fromCountry: z.string().default(""),
  fromCity: z.string().default(""),
  toCountry: z.string().default(""),
  toCity: z.string().default(""),
  items: z.array(quoteItemInputSchema).min(1, "سطر واحد على الأقل"),
  /** عند الإنشاء من طلب الموقع — يُحدَّث حالة الطلب إلى CONVERTED بعد نجاح الإنشاء */
  websiteOrderRequestId: z.string().min(1).optional(),
}).superRefine((data, ctx) => {
  const fc = (data.fromCountry ?? "").trim();
  const tc = (data.toCountry ?? "").trim();
  const anyRouteProvided =
    fc.length > 0 ||
    tc.length > 0 ||
    (data.fromCity ?? "").trim().length > 0 ||
    (data.toCity ?? "").trim().length > 0;

  if (data.isInternational) {
    if (!fc) ctx.addIssue({ code: "custom", path: ["fromCountry"], message: "من: الدولة مطلوبة" });
    if (!tc) ctx.addIssue({ code: "custom", path: ["toCountry"], message: "إلى: الدولة مطلوبة" });
    if (fc && tc && fc === tc) {
      ctx.addIssue({
        code: "custom",
        path: ["toCountry"],
        message: "عرض السعر الدولي يجب أن يكون لمسار دولي (من ≠ إلى).",
      });
    }
    for (let i = 0; i < data.items.length; i++) {
      const it = data.items[i];
      if (!it.hsCode?.trim()) {
        ctx.addIssue({ code: "custom", path: ["items", i, "hsCode"], message: "رمز HS مطلوب" });
      }
      if (!it.origin?.trim()) {
        ctx.addIssue({ code: "custom", path: ["items", i, "origin"], message: "أصل البضاعة مطلوب" });
      }
    }
  } else if (anyRouteProvided) {
    // محلي مع مسار اختياري: إن بدأ المستخدم إدخال المسار نطلب الدول على الأقل.
    if (!fc) ctx.addIssue({ code: "custom", path: ["fromCountry"], message: "من: الدولة مطلوبة" });
    if (!tc) ctx.addIssue({ code: "custom", path: ["toCountry"], message: "إلى: الدولة مطلوبة" });
  }
});

export type QuoteFormData = z.infer<typeof quoteSchema>;
export type QuoteItemFormData = z.infer<typeof quoteItemInputSchema>;
