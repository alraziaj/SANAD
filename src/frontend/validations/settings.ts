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
  /** Default VAT percent per currency (e.g. { "SAR": 15, "BHD": 0 }). */
  taxRatesByCurrency: z.record(z.string(), z.number().min(0).max(100)).optional(),
  internationalWeightRequired: z.boolean().optional(),
  internationalWeightUnit: z.string().trim().min(1).max(20).optional(),
  /** العملة الأساسية للإحصائيات والتحويل بين العملات. */
  statsBaseCurrency: z.string().optional(),
  /**
   * أسعار الصرف: عدد وحدات العملة الأجنبية مقابل 1 وحدة من العملة الأساسية.
   * مثال: base = BHD و { "SAR": 10 } يعني 1 BHD = 10 SAR.
   */
  currencyRates: z.record(z.string(), z.number().positive()).optional(),
  /** أسماء الدول المعتمدة لعروض الأسعار والفواتير (قائمة عرض سعر: من/إلى). */
  operatingCountries: z
    .array(z.string().min(1, "اسم الدولة لا يمكن أن يكون فارغاً"))
    .max(80)
    .optional(),
  /** خريطة اسم الدولة → رمز العملة. */
  countryCurrencyMap: z.record(z.string(), z.string()).optional(),
});

export type SettingsFormData = z.infer<typeof settingsSchema>;
