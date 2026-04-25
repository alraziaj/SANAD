import { z } from "zod";

export const invoiceItemSchema = z.object({
  id: z.string().optional(),
  description: z.string().min(1, "Description is required"),
  hsCode: z.string().default(""),
  origin: z.string().default(""),
  quantity: z.number().positive("Quantity must be greater than 0"),
  /** Line discount (amount) — optional */
  discount: z
    .number()
    .min(0, "Discount must be 0 or more")
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? null : v)),
  unitPrice: z.number().min(0, "Unit price must be 0 or more"),
  total: z.number().min(0),
  sortOrder: z.number().int().default(0),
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

export const invoiceSchema = z.object({
  isInternational: z.boolean().default(false),
  clientId: z.string().min(1, "Client is required"),
  dueDate: z.string().or(z.date()).transform((val) => new Date(val)),
  issueDate: z.string().or(z.date()).transform((val) => new Date(val)).optional(),
  currency: z.string().default("USD"),
  taxRate: z.number().min(0).max(100).default(0),
  /** If true: treat VAT amount as a discount against the gross total (VAT stays shown but is not paid). */
  discountVat: z.boolean().default(false),
  notes: z.string().optional().nullable(),
  /** ربط اختياري بمستودع المستخدم */
  storeId: z
    .string()
    .optional()
    .transform((s) => {
      const t = (s ?? "").trim();
      return t.length ? t : undefined;
    }),
  fromCountry: z.string().default(""),
  fromCity: z.string().default(""),
  toCountry: z.string().default(""),
  toCity: z.string().default(""),
  /** كجم — يُخزَّن للفواتير بالريال SAR فقط */
  totalWeight: z.number().min(0).default(0),
  /** نوع المستند: STANDARD (افتراضي) | STORAGE (تخزين) | SHIPPING (شحن) */
  docType: z.enum(["STANDARD", "STORAGE", "SHIPPING"]).default("STANDARD"),
  periodFrom: optionalDateField,
  periodTo: optionalDateField,
  senderPhone: trimmedNullableString,
  shippingClientRole: z.enum(["SENDER", "RECEIVER"]).optional().nullable().default("RECEIVER"),
  receiverName: trimmedNullableString,
  receiverPhone: trimmedNullableString,
  items: z.array(invoiceItemSchema).min(1, "At least one item is required"),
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
    const role = (data.shippingClientRole ?? "RECEIVER") as "SENDER" | "RECEIVER";
    if (role !== "SENDER" && role !== "RECEIVER") {
      ctx.addIssue({ code: "custom", path: ["shippingClientRole"], message: "خيار العميل (مرسل/مستلم) غير صالح" });
    }
  }

  if (data.isInternational) {
    if (!fc) ctx.addIssue({ code: "custom", path: ["fromCountry"], message: "من: الدولة مطلوبة" });
    if (!tc) ctx.addIssue({ code: "custom", path: ["toCountry"], message: "إلى: الدولة مطلوبة" });
    if (fc && tc && fc === tc) {
      ctx.addIssue({
        code: "custom",
        path: ["toCountry"],
        message: "الفاتورة الدولية يجب أن تكون لمسار دولي (من ≠ إلى).",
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

export type InvoiceFormData = z.infer<typeof invoiceSchema>;
export type InvoiceItemFormData = z.infer<typeof invoiceItemSchema>;
