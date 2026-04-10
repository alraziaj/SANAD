import { z } from "zod";

export const invoiceItemSchema = z.object({
  id: z.string().optional(),
  description: z.string().min(1, "Description is required"),
  hsCode: z.string().default(""),
  origin: z.string().default(""),
  quantity: z.number().positive("Quantity must be greater than 0"),
  unitPrice: z.number().min(0, "Unit price must be 0 or more"),
  total: z.number().min(0),
  sortOrder: z.number().int().default(0),
});

export const invoiceSchema = z.object({
  isInternational: z.boolean().default(false),
  clientId: z.string().min(1, "Client is required"),
  dueDate: z.string().or(z.date()).transform((val) => new Date(val)),
  issueDate: z.string().or(z.date()).transform((val) => new Date(val)).optional(),
  currency: z.string().default("USD"),
  taxRate: z.number().min(0).max(100).default(0),
  notes: z.string().optional().nullable(),
  fromCountry: z.string().default(""),
  fromCity: z.string().default(""),
  toCountry: z.string().default(""),
  toCity: z.string().default(""),
  /** كجم — يُخزَّن للفواتير بالريال SAR فقط */
  totalWeight: z.number().min(0).default(0),
  items: z.array(invoiceItemSchema).min(1, "At least one item is required"),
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
  } else if (anyRouteProvided) {
    if (!fc) ctx.addIssue({ code: "custom", path: ["fromCountry"], message: "من: الدولة مطلوبة" });
    if (!tc) ctx.addIssue({ code: "custom", path: ["toCountry"], message: "إلى: الدولة مطلوبة" });
  }
});

export type InvoiceFormData = z.infer<typeof invoiceSchema>;
export type InvoiceItemFormData = z.infer<typeof invoiceItemSchema>;
