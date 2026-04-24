import { z } from "zod";

export const quoteItemInputSchema = z.object({
  id: z.string().optional(),
  description: z.string().min(1, "الوصف مطلوب"),
  hsCode: z.string().default(""),
  origin: z.string().default(""),
  quantity: z.number().positive("الكمية يجب أن تكون أكبر من صفر"),
  /** خصم البند (مبلغ) — اختياري */
  discount: z
    .number()
    .min(0, "الخصم يجب أن يكون صفراً أو أكثر")
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? null : v)),
  unitPrice: z.number().min(0, "سعر الوحدة يجب أن يكون صفراً أو أكثر"),
  sortOrder: z.number().int().optional(),
});

const optionalDateField = z
  .union([z.string(), z.date(), z.null()])
  .optional()
  .transform((val) => {
    if (val === null || val === undefined || val === "") return null;
    return new Date(val);
  });

const trimmedNullableString = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v ?? "").trim() || null);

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
  /** نوع المستند: STANDARD | STORAGE | SHIPPING */
  docType: z.enum(["STANDARD", "STORAGE", "SHIPPING"]).default("STANDARD"),
  periodFrom: optionalDateField,
  periodTo: optionalDateField,
  senderPhone: trimmedNullableString,
  receiverName: trimmedNullableString,
  receiverPhone: trimmedNullableString,
  items: z.array(quoteItemInputSchema).min(1, "سطر واحد على الأقل"),
  /** عند الإنشاء من طلب الموقع — يُحدَّث حالة الطلب إلى CONVERTED بعد نجاح الإنشاء */
  websiteOrderRequestId: z.string().min(1).optional(),
}).superRefine((data, ctx) => {
  const fc = (data.fromCountry ?? "").trim();
  const tc = (data.toCountry ?? "").trim();

  if (data.docType === "STORAGE") {
    if (!data.periodFrom) {
      ctx.addIssue({ code: "custom", path: ["periodFrom"], message: "بداية فترة التخزين مطلوبة" });
    }
    if (!data.periodTo) {
      ctx.addIssue({ code: "custom", path: ["periodTo"], message: "نهاية فترة التخزين مطلوبة" });
    }
    if (data.periodFrom && data.periodTo && data.periodFrom > data.periodTo) {
      ctx.addIssue({ code: "custom", path: ["periodTo"], message: "نهاية الفترة يجب أن تكون بعد بدايتها" });
    }
  }

  if (data.docType === "SHIPPING") {
    if (!data.receiverName) {
      ctx.addIssue({ code: "custom", path: ["receiverName"], message: "اسم المستلم مطلوب" });
    }
  }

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
  }
});

export type QuoteFormData = z.infer<typeof quoteSchema>;
export type QuoteItemFormData = z.infer<typeof quoteItemInputSchema>;
