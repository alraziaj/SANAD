import { z } from "zod";

export const settingsSchema = z.object({
  name: z.string().min(1).optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  website: z.string().optional(),
  logoUrl: z.string().optional(),
  taxId: z.string().optional(),
  bankDetails: z.string().optional(),
  invoicePrefix: z.string().optional(),
  quotePrefix: z.string().optional(),
  shipmentPrefix: z.string().optional(),
  defaultCurrency: z.string().optional(),
  defaultTaxRate: z.number().min(0).max(100).optional(),
<<<<<<< HEAD
=======
  /** العملة الأساسية لعرض الإحصائيات. */
  statsBaseCurrency: z.string().optional(),
  /**
   * أسعار الصرف إلى العملة الأساسية للإحصائيات.
   * مثال: { "BHD": 10 } يعني 1 BHD = 10 (من عملة statsBaseCurrency).
   */
  currencyRates: z.record(z.string(), z.number().positive()).optional(),
>>>>>>> refs/remotes/origin/main
  /** أسماء الدول المعتمدة لعروض الأسعار والفواتير (قائمة عرض سعر: من/إلى). */
  operatingCountries: z
    .array(z.string().min(1, "اسم الدولة لا يمكن أن يكون فارغاً"))
    .max(80)
    .optional(),
});

export type SettingsFormData = z.infer<typeof settingsSchema>;
